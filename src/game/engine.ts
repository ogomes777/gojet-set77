/** Deterministic 60 Hz arcade simulation shared by the client and score verifier. */
export const RULESET = 2;
export const HZ = 60;
export const DT = 1 / HZ;
export const MAX_TICKS = 20 * 60 * HZ;
export const JUMP_TIME = 1.06;
export const DUCK_TIME = .82;
const FLIGHT_TIME = 6.6;
const LOOKAHEAD = 195;
const LANES = [-1, 0, 1] as const;
const ACTIONS = ['left', 'right', 'jump', 'duck'] as const;
export type Action = typeof ACTIONS[number];
export type Pickup = 'coin' | 'battery' | 'magnet' | 'nitro' | 'lift';
type Hazard = 'barrier' | 'gate' | 'car' | 'bike' | 'truck' | 'van';
export type Kind = Pickup | Hazard;
export type EndReason = 'static' | 'battery' | 'complete';
export interface Input { tick: number; action: Action }
export interface Entity {
  id: number; kind: Kind; lane: number; distance: number; handled: boolean;
  airborne?: boolean;
  height?: number;
}
export interface State {
  tick: number; distance: number; speed: number; lane: number; x: number;
  jump: number; duck: number; battery: number; pressure: number; invincible: number;
  magnet: number; nitro: number; flight: number; guard: boolean; score: number;
  coins: number; hits: number; streak: number; bestStreak: number;
  cleared: number; level: number; over: boolean; reason?: EndReason;
}
export interface GameEvent { type: Pickup | 'hit' | 'clear' | 'end' | 'jump' | 'duck' | 'guard'; value?: number }
export const TRAFFIC = {
  car: { approach: 1.72, width: .45, clearance: 1.44, impact: 1.34 },
  bike: { approach: 1.96, width: .30, clearance: 1.35, impact: .87 },
  truck: { approach: 1.49, width: .48, clearance: Infinity, impact: 2.55 },
  van: { approach: .67, width: .44, clearance: Infinity, impact: 1.98 },
} as const;
export type Vehicle = keyof typeof TRAFFIC;
export const isVehicle = (kind: Kind): kind is Vehicle => Object.hasOwn(TRAFFIC, kind);
export const isPickup = (kind: Kind): kind is Pickup =>
  kind === 'coin' || kind === 'battery' || kind === 'magnet' || kind === 'nitro' || kind === 'lift';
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

export function altitude(s: State) {
  if (s.flight > 0) return 5.35 * Math.min(1, (FLIGHT_TIME - s.flight) / .60, s.flight / .66);
  return s.jump > 0 ? Math.sin((1 - s.jump / JUMP_TIME) * Math.PI) * 2.72 : 0;
}
export function courseSpeed(distance: number, score: number) {
  const progress = distance + score / 210;
  return (23 + 43 * (1 - Math.exp(-progress / 560)) + 26 * (1 - Math.exp(-progress / 3800))) / 3.6;
}
export function gapToEntity(e: Entity, distance: number) {
  return (e.distance - distance) * (isVehicle(e.kind) ? TRAFFIC[e.kind].approach : 1);
}

export class FlowEngine {
  readonly seed: number;
  state: State = {
    tick: 0, distance: 0, speed: 0, lane: 0, x: 0, jump: 0, duck: 0, battery: 100,
    pressure: .15, invincible: 0, magnet: 0, nitro: 0, flight: 0, guard: false, score: 0,
    coins: 0, hits: 0, streak: 0, bestStreak: 0, cleared: 0, level: 1, over: false,
  };
  entities: Entity[] = [];
  inputs: Input[] = [];
  events: GameEvent[] = [];
  private readonly rng: () => number;
  private nextRow = 38;
  private row = 0;
  private id = 0;
  private safeLane = 0;
  private slow = 0;
  private lastLane = -10;
  private points = 0;
  private pendingAction: 'jump' | 'duck' | undefined;
  private failedRow = -1;
  private lastClearDistance = -1;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.rng = seeded(this.seed);
    for (const distance of [8, 11, 14, 17, 20]) this.add('coin', 0, distance);
    this.populate();
  }

  dispatch(action: Action): boolean {
    const s = this.state;
    if (s.over || this.inputs.length >= 12000) return false;
    if (action === 'left' || action === 'right') {
      if (s.tick - this.lastLane < 6) return false;
      const lane = clamp(s.lane + (action === 'left' ? -1 : 1), -1, 1);
      if (lane === s.lane) return false;
      s.lane = lane;
      this.lastLane = s.tick;
    } else if (action === 'jump') {
      if (s.flight > 0 || s.jump > 0) return false;
      s.duck = 0;
      s.jump = JUMP_TIME;
      this.pendingAction = 'jump';
    } else if (action === 'duck') {
      if (s.flight > 0 || s.duck > 0) return false;
      s.jump = 0;
      s.duck = DUCK_TIME;
      this.pendingAction = 'duck';
    } else return false;
    this.inputs.push({ tick: s.tick, action });
    return true;
  }

  private add(kind: Kind, lane: number, distance: number, airborne = false, height?: number) {
    this.entities.push({ id: this.id++, kind, lane, distance, handled: false, airborne, height });
  }

  private populate() {
    while (this.nextRow < this.state.distance + LOOKAHEAD) {
      const d = this.nextRow;
      const safe = LANES.filter(lane => Math.abs(lane - this.safeLane) <= 1);
      this.safeLane = safe[Math.floor(this.rng() * safe.length)];
      const blocked = LANES.filter(lane => lane !== this.safeLane);
      if (this.rng() < .5) blocked.reverse();
      // Each encounter has a ground route. The signed encounter coordinate is shared
      // by traffic, collisions and the renderer, including cars closing in head-on.
      const first = this.row === 0 ? 'car' : this.pickHazard(d);
      const second = d >= 112 && (d > 370 || this.rng() < .55) ? this.pickHazard(d) : undefined;
      this.add(first, blocked[0], d);
      if (second) this.add(second, blocked[1], d);
      this.addSupplies(d);
      if (this.row % 3 === 2) {
        const coinLane = first === 'car' || first === 'gate' ? blocked[0] : blocked[1];
        const hazard = coinLane === blocked[0] ? first : second;
        if (hazard === 'car' || hazard === 'gate') this.addRiskLine(d, coinLane, hazard);
      }
      this.row++;
      this.nextRow += courseSpeed(d, d * 32) * (2.52 + this.rng() * .50);
    }
  }

  private pickHazard(distance: number): Hazard {
    const roll = this.rng();
    if (distance > 150 && roll < .22) return 'gate';
    if (distance > 260 && roll < .39) return 'truck';
    if (distance > 220 && roll > .88) return 'van';
    if (roll < .54) return 'car';
    return roll < .75 ? 'bike' : 'barrier';
  }

  private addSupplies(d: number) {
    const lane = this.safeLane;
    if (this.row % 12 === 5) this.add('lift', lane, d - 5);
    else if (this.row % 9 === 3) this.add('nitro', lane, d - 5);
    else if (this.row % 9 === 7) this.add('magnet', lane, d - 5);
    else if (this.row % 7 === 6) this.add('battery', lane, d - 5);
    else for (const offset of [-8, -5.4, -2.8, -.2, 2.4]) this.add('coin', lane, d + offset);

    if (this.row > 4) {
      for (const offset of [-1, 4, 9, 14]) {
        const airLane = LANES[(this.row + Number(offset >= 9)) % LANES.length];
        this.add('coin', airLane, d + offset, true);
      }
    }
  }

  private addRiskLine(d: number, lane: number, hazard: 'car' | 'gate') {
    const stride = Math.max(1.6, courseSpeed(d, d * 32) * .15);
    for (const index of [-2,-1,0,1,2]) {
      const height = hazard === 'gate' ? .62 : [1.98,2.94,3.55,3.07,1.95][index+2];
      this.add('coin',lane,d+index*stride,false,height);
    }
  }

  private collect(kind: Pickup) {
    const s = this.state;
    if (kind === 'coin') {
      s.coins++;
      this.points += 34 + Math.min(56, s.streak * 2);
      s.pressure = Math.max(.06, s.pressure - .009);
    }
    if (kind === 'battery') {
      s.battery = Math.min(100, s.battery + 30);
      s.guard = true;
    }
    if (kind === 'magnet') s.magnet = 9;
    if (kind === 'nitro') {
      s.nitro = 5.5;
      this.slow = 0;
      s.pressure = Math.max(.06, s.pressure - .17);
    }
    if (kind === 'lift') {
      s.flight = FLIGHT_TIME;
      s.jump = 0;
      s.duck = 0;
    }
    this.events.push({ type: kind });
  }

  private hit() {
    const s = this.state;
    if (s.guard) {
      s.guard = false;
      s.invincible = .82;
      this.events.push({ type: 'guard' });
      return;
    }
    s.hits++;
    s.streak = 0;
    s.pressure = Math.min(1, s.pressure + .37);
    s.battery = Math.max(0, s.battery - 12);
    s.invincible = 1.30;
    this.slow = 1.18;
    this.events.push({ type: 'hit' });
  }

  private resolve(e: Entity, previous: number) {
    const s = this.state, gap = gapToEntity(e, s.distance), oldGap = gapToEntity(e, previous);
    const h = altitude(s);
    if (isPickup(e.kind)) {
      const reach = s.magnet > 0 && e.kind === 'coin' ? 2.05 : .44;
      const heightMatches = e.airborne ? h >= 3.45 : e.height == null
        ? h < 1.87 || (s.magnet > 0 && h < 2.8)
        : Math.abs(h + .97 - e.height) < (s.magnet > 0 ? 1.65 : .8);
      if (oldGap >= -.66 && gap <= .66 && Math.abs(s.x - e.lane) < reach && heightMatches) {
        e.handled = true;
        this.collect(e.kind);
      } else if (gap < -.66) e.handled = true;
      return;
    }
    const traffic = isVehicle(e.kind) ? TRAFFIC[e.kind] : undefined;
    const impact = traffic?.impact ?? .64;
    if (gap > impact) return;
    e.handled = true;
    const withinLane = Math.abs(s.x - e.lane) < (traffic?.width ?? .45);
    const clearance = traffic?.clearance ?? .50;
    const protectedRide = s.flight > 0 || s.nitro > 0 || s.invincible > 0;
    const avoided = e.kind === 'gate' ? s.duck > 0 : h >= clearance;
    if (withinLane && !protectedRide && !avoided) {
      this.hit();
      this.failedRow=e.distance;
      return;
    }
    // The target row is handled once per hazard, but a successful move counts once per encounter.
    if (e.distance === this.lastClearDistance || e.distance === this.failedRow || s.invincible > 0 ||
      this.entities.some(other=>other.distance===e.distance&&!other.handled&&!isPickup(other.kind))) return;
    this.lastClearDistance = e.distance;
    s.cleared++;
    s.streak++;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    s.pressure = Math.max(.06, s.pressure - .025);
    this.points += 45 + Math.min(155, s.streak * 5);
    this.events.push({ type: 'clear' });
  }
  step() {
    const s = this.state;
    this.events = [];
    if (s.over) return;
    if (this.pendingAction) {
      this.events.push({ type: this.pendingAction });
      this.pendingAction = undefined;
    }
    s.tick++;
    this.slow = Math.max(0, this.slow - DT);
    s.invincible = Math.max(0, s.invincible - DT);
    s.jump = Math.max(0, s.jump - DT);
    s.duck = Math.max(0, s.duck - DT);
    s.magnet = Math.max(0, s.magnet - DT);
    s.nitro = Math.max(0, s.nitro - DT);
    s.flight = Math.max(0, s.flight - DT);
    s.x += (s.lane - s.x) * (1 - Math.exp(-DT * (s.flight > 0 ? 12 : 19)));

    const target = courseSpeed(s.distance, s.score) * (s.nitro > 0 ? 1.30 : this.slow > 0 ? .61 : 1);
    s.speed += (target - s.speed) * DT * 3.1;
    const previous = s.distance;
    s.distance += s.speed * DT;
    s.level = Math.min(99, 1 + Math.floor(s.distance / 240 + s.score / 32500));
    s.battery = Math.max(0, s.battery - DT * .66);
    s.pressure = Math.min(1, s.pressure + DT * (.003 + Math.min(.005, s.level * .00035)));

    for (const entity of this.entities) {
      if (!entity.handled) this.resolve(entity, previous);
    }
    this.entities = this.entities.filter(e => e.distance > s.distance - 12);
    this.populate();
    this.points += (s.distance - previous) * (20 + s.level * 2 + Math.min(28, s.streak));
    s.score = Math.floor(this.points);
    if (s.pressure >= 1 || s.battery <= 0 || s.tick >= MAX_TICKS) {
      s.over = true;
      s.reason = s.pressure >= 1 ? 'static' : s.battery <= 0 ? 'battery' : 'complete';
      this.events.push({ type: 'end' });
    }
  }
}

export function replay(seed: number, inputs: Input[], ticks: number) {
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > MAX_TICKS || inputs.length > 12000) throw new Error('Invalid duration');
  const engine = new FlowEngine(seed);
  let index = 0, previous = -1;
  for (const input of inputs) {
    if (!Number.isInteger(input.tick) || input.tick < previous || input.tick < 0 || input.tick >= ticks ||
      !ACTIONS.includes(input.action)) throw new Error('Invalid input');
    previous = input.tick;
  }
  for (let tick = 0; tick < ticks; tick++) {
    while (index < inputs.length && inputs[index].tick === tick) {
      if (!engine.dispatch(inputs[index++].action)) throw new Error('Impossible input');
    }
    if (engine.state.over) throw new Error('Run already ended');
    engine.step();
  }
  if (index !== inputs.length) throw new Error('Unconsumed input');
  return engine.state;
}
