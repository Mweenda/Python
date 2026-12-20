export interface Cell {
  x: number;
  z: number;
}

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type FruitType = 'banana' | 'orange' | 'apple' | 'pineapple' | 'watermelon';

export type BoardTheme = 'grass' | 'wood';

export interface FruitMeta {
  type: FruitType;
  label: string;
  color: string;
  accentColor: string;
  points: number;
  growthPercent: number;
  spawnWeight: number;
  perkLabel: string;
  rare?: boolean;
}

export const FRUIT_TYPES: FruitMeta[] = [
  {
    type: 'banana',
    label: 'Banana',
    color: '#eab308',
    accentColor: '#fef08a',
    points: 10,
    growthPercent: 50,
    spawnWeight: 30,
    perkLabel: 'Light bite',
  },
  {
    type: 'orange',
    label: 'Orange',
    color: '#ea580c',
    accentColor: '#fdba74',
    points: 15,
    growthPercent: 100,
    spawnWeight: 26,
    perkLabel: 'Steady growth',
  },
  {
    type: 'apple',
    label: 'Apple',
    color: '#dc2626',
    accentColor: '#fca5a5',
    points: 25,
    growthPercent: 150,
    spawnWeight: 25,
    perkLabel: 'Crisp boost',
  },
  {
    type: 'pineapple',
    label: 'Pineapple',
    color: '#ca8a04',
    accentColor: '#fde047',
    points: 45,
    growthPercent: 200,
    spawnWeight: 14,
    perkLabel: 'Big harvest',
  },
  {
    type: 'watermelon',
    label: 'Watermelon',
    color: '#15803d',
    accentColor: '#f43f5e',
    points: 80,
    growthPercent: 300,
    spawnWeight: 5,
    perkLabel: 'Rare feast',
    rare: true,
  },
];

export function getFruitMeta(type: FruitType): FruitMeta {
  return FRUIT_TYPES.find((f) => f.type === type) ?? FRUIT_TYPES[0];
}

export type SolverMode = 'manual' | 'bfs_tail' | 'hamiltonian' | 'hybrid';

export type CameraPreset = 'broadcast' | 'chase' | 'top' | 'orbit';

export type VisionLayer = 'composite' | 'heatmap' | 'safety' | 'cycle' | 'mask';

export type GameStatus = 'running' | 'paused' | 'gameover' | 'victory';

export type PlannerState =
  | 'Manual Pilot'
  | 'BFS Shortest Path'
  | 'Tail-Safety Fallback'
  | 'Hamiltonian Cycle'
  | 'Hamiltonian Shortcut'
  | 'Flood-Fill Escape'
  | 'Idle';

export interface GridConfig {
  id: '12x12' | '16x16' | '20x20';
  label: string;
  cols: number;
  rows: number;
}

export const GRID_CONFIGS: GridConfig[] = [
  { id: '12x12', label: '12×12', cols: 12, rows: 12 },
  { id: '16x16', label: '16×16', cols: 16, rows: 16 },
  { id: '20x20', label: '20×20', cols: 20, rows: 20 },
];

export interface SolverPlan {
  nextDir: Direction;
  state: PlannerState;
  reason: string;
  bfsPath: Cell[];
  tailPath: Cell[];
  distMap: Int32Array | null;
  maxDist: number;
  tailSafe: boolean;
  reachableCount: number;
  solveTimeMs: number;
}

export interface VerificationResult {
  runs: number;
  wins: number;
  deaths: number;
  avgTicks: number;
  elapsedMs: number;
  gridLabel: string;
}

export interface BonusOrb {
  cell: Cell;
  fruitType: FruitType;
  remaining: number;
  maxDuration: number;
}

export interface FruitPickupToast {
  id: number;
  label: string;
  points: number;
  growthPercent: number;
  color: string;
  rare?: boolean;
}

export interface TelemetrySnapshot {
  status: GameStatus;
  mode: SolverMode;
  cols: number;
  rows: number;
  score: number;
  bestScore: number;
  length: number;
  totalCells: number;
  fillPercent: number;
  streak: number;
  speed: number;
  ticks: number;
  growthChargePercent: number;
  fruitType: FruitType;
  fruitLabel: string;
  fruitColor: string;
  fruitPoints: number;
  fruitGrowthPercent: number;
  fruitRare: boolean;
  eatenCounts: Record<FruitType, number>;
  plannerState: PlannerState;
  plannerReason: string;
  bfsLength: number;
  tailPathLength: number;
  tailSafe: boolean;
  reachableCount: number;
  solveTimeMs: number;
  avgSolveTimeMs: number;
  headSubCell: { x: number; z: number };
  heading: Direction;
  hasBonusOrb: boolean;
  bonusFruitLabel: string;
  bonusTimeLeft: number;
  lastEvent: 'none' | 'eat' | 'bonus' | 'crash' | 'win';
  calibration: {
    gridWidth: number;
    gridHeight: number;
    boardHexA: string;
    boardHexB: string;
    snakeHex: string;
    foodHex: string;
  };
}

export const DIR_VECTORS: Record<Direction, Cell> = {
  UP: { x: 0, z: -1 },
  DOWN: { x: 0, z: 1 },
  LEFT: { x: -1, z: 0 },
  RIGHT: { x: 1, z: 0 },
};

export const OPPOSITE_DIR: Record<Direction, Direction> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

export function vectorToDir(dx: number, dz: number): Direction {
  if (dx === 1 && dz === 0) return 'RIGHT';
  if (dx === -1 && dz === 0) return 'LEFT';
  if (dx === 0 && dz === -1) return 'UP';
  return 'DOWN';
}

export function turnRelative(current: Direction, turn: 'left' | 'right'): Direction {
  const order: Direction[] = ['UP', 'RIGHT', 'DOWN', 'LEFT'];
  const idx = order.indexOf(current);
  return order[(idx + (turn === 'right' ? 1 : 3)) % 4];
}
