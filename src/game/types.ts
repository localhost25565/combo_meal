export type FighterId = "stack" | "crinkle" | "frank" | "pao" | "dina" | "kwek" | "cone" | "pizza" | "boba" | "donut";

/** 0 is player one, 1 is player two. */
export type Side = 0 | 1;

export type Input = {
  /** -1 is screen left, 1 is screen right. */
  x: number;
  /** 1 jumps, -1 ducks. */
  y: number;
  block: boolean;
  punch: boolean;
  /** With a full bar, this is the finisher instead. */
  kick: boolean;
};

/** p0, p1 and so on are the steps of a fighter's own punch combo. */
export type MoveId = `p${number}` | "kick" | "launcher" | "low" | "air" | "throw" | "finisher";

export type StateName =
  | "idle"
  | "walk"
  | "dash"
  | "backdash"
  | "guard"
  | "crouch"
  | "jump"
  | "attack"
  | "blockstun"
  | "hitstun"
  | "launched"
  | "down"
  | "getup"
  | "dizzy"
  | "ko"
  | "win";

export type Finisher =
  | { kind: "slam"; damage: number; radius: number }
  | { kind: "bounce"; damage: number; radius: number }
  | { kind: "rush"; damage: number }
  | { kind: "fries"; damage: number; count: number }
  | { kind: "beats"; damage: number; radius: number; count: number }
  | { kind: "lob"; damage: number; radius: number }
  | { kind: "swirl"; damage: number; hits: number; radius: number }
  | { kind: "boomerang"; damage: number }
  | { kind: "stream"; damage: number; count: number }
  | { kind: "roll"; damage: number; hits: number };

export type FighterSpec = {
  id: FighterId;
  name: string;
  finisherName: string;
  blurb: string;
  color: string;
  /** 1 is average for all three. */
  power: number;
  speed: number;
  reach: number;
  finisher: Finisher;
};

type Stats = { hits: number; bestCombo: number; damage: number; blocks: number };

export type Fighter = {
  side: Side;
  spec: FighterSpec;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  /** Unit vector the fighter is facing. */
  hx: number;
  hz: number;
  hp: number;
  meter: number;
  guard: number;
  state: StateName;
  /** Frames spent in the current state. */
  t: number;
  /** Frames left in a stun-like state. */
  stun: number;
  move: MoveId | null;
  /** Hits this move has already landed or had blocked. */
  moveHits: number;
  /** Which side the last blow came from, used to vary the reaction pose. */
  hurtHigh: boolean;
  combo: number;
  juggle: number;
  /** Set when a finisher lands the KO: whose finisher it was. */
  servedBy: FighterId | null;
  prev: Input;
  /** Above 0, a hit that lands now is parried. Counts down past 0 until the next tap of block can parry. */
  parry: number;
  buffer: MoveButton | null;
  bufferAge: number;
  /** The last tap of A or D, as 1 toward the opponent or -1 away, and its age. 0 when nothing is waiting for a second tap. */
  tap: number;
  tapAge: number;
  /** A double tap waiting to become a dash (1) or a backdash (-1), and its age. */
  dash: number;
  dashAge: number;
  stats: Stats;
};

/** Punch while holding block is a throw. */
export type MoveButton = "punch" | "kick" | "throw";

export type ShotKind = "fry" | "egg" | "pizza" | "pearl";

type Projectile = {
  id: number;
  owner: Side;
  kind: ShotKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  /** Only lobbed shots rise and fall. */
  vy: number;
  life: number;
  damage: number;
  /** A pizza has already hit on this pass. It can hit once more on the way back. */
  spent: boolean;
};

export type Wave = {
  id: number;
  owner: Side;
  x: number;
  z: number;
  r: number;
  max: number;
  damage: number;
  /** Knocks the target off their feet. */
  launch: number;
  hit: boolean;
};

export type GameEvent =
  | { type: "round"; round: number }
  | { type: "fight" }
  /** `counter` is a hit on someone in the middle of an attack, who flinches for longer. `softened` is a middle attack on someone standing still. */
  | { type: "hit"; side: Side; x: number; y: number; z: number; damage: number; heavy: boolean; combo: number; counter: boolean; softened: boolean }
  | { type: "block"; side: Side; x: number; y: number; z: number }
  | { type: "parry"; side: Side; x: number; y: number; z: number }
  | { type: "throw"; side: Side }
  | { type: "throwBreak"; x: number; y: number; z: number }
  | { type: "dash"; side: Side; back: boolean }
  | { type: "whiff"; side: Side; heavy: boolean }
  | { type: "finisher"; side: Side }
  | { type: "shoot"; side: Side; kind: ShotKind }
  | { type: "slam"; x: number; z: number }
  | { type: "guardbreak"; side: Side }
  | { type: "land"; x: number; z: number }
  | { type: "ko"; side: Side; perfect: boolean; served: boolean }
  | { type: "timeup" }
  | { type: "roundEnd"; winner: Side | null }
  | { type: "matchEnd"; winner: Side | null };

type Phase = "intro" | "fight" | "roundEnd" | "matchEnd";

export type Match = {
  fighters: [Fighter, Fighter];
  projectiles: Projectile[];
  waves: Wave[];
  phase: Phase;
  /** Frames spent in the current phase. */
  t: number;
  /** Frames left on the round clock. */
  clock: number;
  round: number;
  wins: [number, number];
  hitstop: number;
  roundWinner: Side | null;
  winner: Side | null;
  /** Whether each side wears the second flavor of their fighter. It changes nothing about how they fight. */
  seconds: [boolean, boolean];
  /** A browser's guess at what comes next online. Blows do not land and rounds do not end, because only the server decides those. */
  guessing?: boolean;
  nextId: number;
  events: GameEvent[];
};
