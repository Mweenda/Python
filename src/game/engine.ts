import {
  buildHamiltonianCycle,
  computeSolverPlan,
  HamiltonianCycle,
} from './algorithms';
import {
  BonusOrb,
  Cell,
  DIR_VECTORS,
  Direction,
  FRUIT_TYPES,
  FruitMeta,
  FruitType,
  GameStatus,
  OPPOSITE_DIR,
  SolverMode,
  SolverPlan,
  TelemetrySnapshot,
  vectorToDir,
} from './types';

export interface GameEvent {
  type: 'eat' | 'bonus' | 'crash' | 'win';
  cell: Cell;
  fruitType?: FruitType;
  pointsAwarded?: number;
  growthPercent?: number;
  streak?: number;
}

const BEST_SCORE_KEY_PREFIX = 'vipera_grid_best_';

function pickWeightedFruit(): FruitMeta {
  const totalWeight = FRUIT_TYPES.reduce((sum, f) => sum + f.spawnWeight, 0);
  let roll = Math.random() * totalWeight;
  for (const fruit of FRUIT_TYPES) {
    roll -= fruit.spawnWeight;
    if (roll <= 0) return fruit;
  }
  return FRUIT_TYPES[0];
}

export class SnakeEngine {
  public cols: number;
  public rows: number;
  public cycle: HamiltonianCycle;

  public status: GameStatus = 'running';
  public mode: SolverMode = 'hybrid';
  public speed = 10; // cells per second

  public snake: Cell[] = [];
  public prevSnake: Cell[] = [];
  public food: Cell = { x: 8, z: 8 };
  public currentFruit: FruitMeta = FRUIT_TYPES[2]; // start with crisp apple
  public bonusOrb: BonusOrb | null = null;
  public heading: Direction = 'RIGHT';
  private inputQueue: Direction[] = [];

  public score = 0;
  public bestScore = 0;
  public streak = 0;
  public ticks = 0;
  public moveProgress = 0;
  public growthPending = 0; // fractional segment accumulator from fruit growth %
  private tickAccumulator = 0;
  private waitingForManualInput = false;
  private eatPulse = 0;
  private lastEvent: TelemetrySnapshot['lastEvent'] = 'none';
  private foodCounter = 0;
  private eatenCounts: Record<FruitType, number> = {
    banana: 0,
    orange: 0,
    apple: 0,
    pineapple: 0,
    watermelon: 0,
  };

  public plan: SolverPlan;
  public diagnosticsEnabled = false;
  private solveSamples: number[] = [];
  private onEvent?: (ev: GameEvent) => void;

  constructor(cols = 16, rows = 16, onEvent?: (ev: GameEvent) => void) {
    this.cols = cols;
    this.rows = rows;
    this.onEvent = onEvent;
    this.cycle = buildHamiltonianCycle(cols, rows);
    this.bestScore = this.loadBestScore();
    this.plan = {
      nextDir: 'RIGHT',
      state: 'Idle',
      reason: 'Initializing lawn and closed cycle',
      bfsPath: [],
      tailPath: [],
      distMap: null,
      maxDist: 1,
      tailSafe: true,
      reachableCount: cols * rows,
      solveTimeMs: 0,
    };
    this.reset('hybrid');
  }

  private loadBestScore(): number {
    try {
      const val = window.localStorage.getItem(`${BEST_SCORE_KEY_PREFIX}${this.cols}x${this.rows}`);
      if (!val) return 0;
      const parsed = Number.parseInt(val, 10);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) return 0;
      return parsed;
    } catch {
      return 0;
    }
  }

  private saveBestScore(): void {
    try {
      const safeScore = Math.max(0, Math.min(1_000_000, Math.floor(this.bestScore)));
      this.bestScore = safeScore;
      window.localStorage.setItem(
        `${BEST_SCORE_KEY_PREFIX}${this.cols}x${this.rows}`,
        String(safeScore),
      );
    } catch {
      // ignore storage errors
    }
  }

  public syncExternalBestScore(externalBest: number): void {
    if (!Number.isFinite(externalBest)) return;
    const clamped = Math.max(0, Math.min(1_000_000, Math.floor(externalBest)));
    if (clamped > this.bestScore) {
      this.bestScore = clamped;
      this.saveBestScore();
    }
  }

  public setDiagnosticsEnabled(enabled: boolean): void {
    this.diagnosticsEnabled = enabled;
    if (enabled) {
      this.refreshPlan();
    }
  }

  public setGridSize(cols: number, rows: number): void {
    const safeCols = Math.max(6, Math.min(28, Math.floor(Number.isFinite(cols) ? cols : 16)));
    const safeRows = Math.max(6, Math.min(28, Math.floor(Number.isFinite(rows) ? rows : 16)));
    const evenCols = safeCols % 2 === 0 ? safeCols : safeCols - 1;
    const evenRows = safeRows % 2 === 0 ? safeRows : safeRows - 1;
    this.cols = evenCols;
    this.rows = evenRows;
    this.cycle = buildHamiltonianCycle(evenCols, evenRows);
    this.bestScore = this.loadBestScore();
    this.reset(this.mode);
  }

  public setMode(mode: SolverMode): void {
    this.mode = mode;
    this.inputQueue = [];
    if (this.status === 'gameover' || this.status === 'victory') {
      this.reset(mode);
      return;
    }
    this.refreshPlan();
  }

  public setSpeed(cellsPerSec: number): void {
    if (!Number.isFinite(cellsPerSec)) return;
    const nextSpeed = Math.max(3, Math.min(30, Math.round(cellsPerSec)));
    this.speed = nextSpeed;
    const tickInterval = 1 / nextSpeed;
    if (this.tickAccumulator > tickInterval) {
      this.tickAccumulator = tickInterval * 0.99;
    }
    this.moveProgress = Math.min(1, this.tickAccumulator / tickInterval);
  }

  public reset(mode: SolverMode = this.mode): void {
    this.mode = mode;
    this.waitingForManualInput = mode === 'manual';
    this.status = 'running';
    this.score = 0;
    this.streak = 0;
    this.ticks = 0;
    this.foodCounter = 0;
    this.growthPending = 0;
    this.bonusOrb = null;
    this.inputQueue = [];
    this.moveProgress = 0;
    this.tickAccumulator = 0;
    this.eatPulse = 0;
    this.lastEvent = 'none';
    this.solveSamples = [];
    this.eatenCounts = { banana: 0, orange: 0, apple: 0, pineapple: 0, watermelon: 0 };

    const startLen = 4;
    this.snake = [];
    if (mode === 'manual') {
      const startX = Math.floor(this.cols / 2);
      const startZ = Math.floor(this.rows / 2);
      for (let i = 0; i < startLen; i++) {
        this.snake.push({ x: startX - i, z: startZ });
      }
    } else {
      for (let i = startLen - 1; i >= 0; i--) {
        const c = this.cycle.cycle[i];
        this.snake.push({ x: c.x, z: c.z });
      }
    }
    this.prevSnake = this.snake.map((c) => ({ ...c }));
    this.heading = vectorToDir(
      this.snake[0].x - this.snake[1].x,
      this.snake[0].z - this.snake[1].z,
    );

    this.spawnFood();
    this.refreshPlan();
  }

  public togglePause(): void {
    if (this.status === 'running') {
      this.status = 'paused';
    } else if (this.status === 'paused') {
      this.status = 'running';
    } else if (this.status === 'gameover' || this.status === 'victory') {
      this.reset(this.mode);
    }
  }

  public get steeringHeading(): Direction {
    return this.inputQueue[this.inputQueue.length - 1] ?? this.heading;
  }

  public queueDirection(dir: Direction): void {
    if (this.mode !== 'manual') {
      this.mode = 'manual';
      this.inputQueue = [];
    }
    if (this.status === 'paused') {
      this.status = 'running';
    }
    if (this.status !== 'running') return;
    this.waitingForManualInput = false;

    const lastDir = this.steeringHeading;

    if (dir === lastDir || dir === OPPOSITE_DIR[lastDir]) return;
    if (this.inputQueue.length < 2) {
      this.inputQueue.push(dir);
    }
  }

  private spawnFood(): void {
    const occupied = new Uint8Array(this.cols * this.rows);
    for (const s of this.snake) occupied[s.z * this.cols + s.x] = 1;
    if (this.bonusOrb) occupied[this.bonusOrb.cell.z * this.cols + this.bonusOrb.cell.x] = 1;

    const empties: Cell[] = [];
    for (let z = 0; z < this.rows; z++) {
      for (let x = 0; x < this.cols; x++) {
        if (!occupied[z * this.cols + x]) empties.push({ x, z });
      }
    }
    if (empties.length === 0) return;

    this.food = empties[Math.floor(Math.random() * empties.length)];

    // Introduce core fruits nicely early on, then use weighted rarity including rare Watermelon
    if (this.foodCounter === 0) this.currentFruit = FRUIT_TYPES.find((f) => f.type === 'apple')!;
    else if (this.foodCounter === 1) this.currentFruit = FRUIT_TYPES.find((f) => f.type === 'banana')!;
    else if (this.foodCounter === 2) this.currentFruit = FRUIT_TYPES.find((f) => f.type === 'orange')!;
    else if (this.foodCounter === 3) this.currentFruit = FRUIT_TYPES.find((f) => f.type === 'pineapple')!;
    else this.currentFruit = pickWeightedFruit();
  }

  private maybeSpawnBonusOrb(): void {
    if (this.bonusOrb || this.snake.length > this.cols * this.rows * 0.72) return;
    // Periodically offer a timed rare Watermelon bonus so players get exciting perk moments
    if (this.foodCounter > 0 && this.foodCounter % 6 === 0) {
      const occupied = new Uint8Array(this.cols * this.rows);
      for (const s of this.snake) occupied[s.z * this.cols + s.x] = 1;
      occupied[this.food.z * this.cols + this.food.x] = 1;
      const empties: Cell[] = [];
      for (let z = 0; z < this.rows; z++) {
        for (let x = 0; x < this.cols; x++) {
          if (!occupied[z * this.cols + x]) empties.push({ x, z });
        }
      }
      if (empties.length > 0) {
        const cell = empties[Math.floor(Math.random() * empties.length)];
        const duration = Math.max(8, 14 - Math.floor(this.speed / 5));
        this.bonusOrb = {
          cell,
          fruitType: 'watermelon',
          remaining: duration,
          maxDuration: duration,
        };
      }
    }
  }

  public refreshPlan(): void {
    if (this.mode === 'manual' && !this.diagnosticsEnabled) return;
    const plan = computeSolverPlan(
      this.mode,
      this.cols,
      this.rows,
      this.snake,
      this.food,
      this.heading,
      this.cycle,
    );
    this.plan = plan;
    this.solveSamples.push(plan.solveTimeMs);
    if (this.solveSamples.length > 40) this.solveSamples.shift();
  }

  public getEatPulse(): number {
    return this.eatPulse;
  }

  public update(dt: number): void {
    const clampedDt = Math.min(dt, 0.05);
    this.eatPulse = Math.max(0, this.eatPulse - clampedDt * 2.8);

    if (this.status !== 'running') return;
    if (this.mode === 'manual' && this.waitingForManualInput) {
      this.moveProgress = 0;
      return;
    }

    if (this.bonusOrb) {
      this.bonusOrb.remaining -= clampedDt;
      if (this.bonusOrb.remaining <= 0) {
        this.bonusOrb = null;
      }
    }

    const tickInterval = 1 / this.speed;
    this.tickAccumulator += clampedDt;

    let steps = 0;
    while (this.tickAccumulator >= tickInterval && steps < 4) {
      this.tickAccumulator -= tickInterval;
      this.step();
      steps++;
      if (this.status !== 'running') {
        this.tickAccumulator = 0;
        this.moveProgress = 0;
        return;
      }
    }

    this.moveProgress = Math.min(1, this.tickAccumulator / tickInterval);
  }

  private step(): void {
    this.prevSnake = this.snake.map((c) => ({ ...c }));

    if (this.mode === 'manual') {
      if (this.inputQueue.length > 0) {
        const next = this.inputQueue.shift()!;
        if (next !== OPPOSITE_DIR[this.heading]) {
          this.heading = next;
        }
      }
    } else {
      this.refreshPlan();
      const proposed = this.plan.nextDir;
      if (proposed !== OPPOSITE_DIR[this.heading]) {
        this.heading = proposed;
      }
    }

    const delta = DIR_VECTORS[this.heading];
    const head = this.snake[0];
    const nx = head.x + delta.x;
    const nz = head.z + delta.z;

    if (nx < 0 || nx >= this.cols || nz < 0 || nz >= this.rows) {
      this.triggerCrash({ x: head.x, z: head.z });
      return;
    }

    const willEat = nx === this.food.x && nz === this.food.z;
    const willBonus =
      this.bonusOrb !== null && nx === this.bonusOrb.cell.x && nz === this.bonusOrb.cell.z;

    let projectedGrowth = this.growthPending;
    if (willEat) projectedGrowth += this.currentFruit.growthPercent / 100;
    if (willBonus) projectedGrowth += 3.0; // Watermelon bonus +300%

    const willKeepTail = projectedGrowth >= 1;
    const bodyLimit = willKeepTail ? this.snake.length : this.snake.length - 1;
    for (let i = 0; i < bodyLimit; i++) {
      if (this.snake[i].x === nx && this.snake[i].z === nz) {
        this.triggerCrash({ x: nx, z: nz });
        return;
      }
    }

    const nextHead: Cell = { x: nx, z: nz };
    this.snake.unshift(nextHead);
    this.ticks++;

    if (willEat) {
      this.streak++;
      this.foodCounter++;
      this.eatenCounts[this.currentFruit.type]++;
      const streakBonus = Math.min(this.streak * 2, 16);
      const awarded = this.currentFruit.points + streakBonus;
      this.score += awarded;
      this.growthPending += this.currentFruit.growthPercent / 100;
      this.eatPulse = 1;
      this.lastEvent = 'eat';
      this.onEvent?.({
        type: 'eat',
        cell: nextHead,
        fruitType: this.currentFruit.type,
        pointsAwarded: awarded,
        growthPercent: this.currentFruit.growthPercent,
        streak: this.streak,
      });
    }

    if (willBonus && this.bonusOrb) {
      const bonusMeta = FRUIT_TYPES.find((f) => f.type === this.bonusOrb!.fruitType)!;
      const bonusPoints = Math.max(100, bonusMeta.points + 20);
      this.eatenCounts[this.bonusOrb.fruitType]++;
      this.score += bonusPoints;
      this.growthPending += bonusMeta.growthPercent / 100;
      this.eatPulse = 1;
      this.lastEvent = 'bonus';
      this.onEvent?.({
        type: 'bonus',
        cell: nextHead,
        fruitType: this.bonusOrb.fruitType,
        pointsAwarded: bonusPoints,
        growthPercent: bonusMeta.growthPercent,
        streak: this.streak,
      });
      this.bonusOrb = null;
    }

    if (this.growthPending >= 1) {
      this.growthPending = Math.max(0, this.growthPending - 1);
    } else {
      this.snake.pop();
    }

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore();
    }

    if (this.snake.length >= this.cols * this.rows) {
      this.status = 'victory';
      this.lastEvent = 'win';
      this.moveProgress = 1;
      this.growthPending = 0;
      this.onEvent?.({ type: 'win', cell: nextHead });
      this.refreshPlan();
      return;
    }

    if (willEat) {
      this.spawnFood();
      this.maybeSpawnBonusOrb();
    }

    this.refreshPlan();
  }

  private triggerCrash(cell: Cell): void {
    this.status = 'gameover';
    this.lastEvent = 'crash';
    this.streak = 0;
    this.onEvent?.({ type: 'crash', cell });
  }

  public getInterpolatedHead(): { x: number; z: number } {
    if (this.snake.length === 0) return { x: 0, z: 0 };
    const curr = this.snake[0];
    const prev = this.prevSnake[0] ?? curr;
    const t = this.status === 'running' ? this.moveProgress : 1;
    return {
      x: prev.x + (curr.x - prev.x) * t,
      z: prev.z + (curr.z - prev.z) * t,
    };
  }

  public getInterpolatedBody(): { x: number; z: number }[] {
    const t = this.status === 'running' ? this.moveProgress : 1;
    const len = this.snake.length;
    const out: { x: number; z: number }[] = new Array(len);
    for (let i = 0; i < len; i++) {
      const curr = this.snake[i];
      const prev = this.prevSnake[i] ?? curr;
      out[i] = {
        x: prev.x + (curr.x - prev.x) * t,
        z: prev.z + (curr.z - prev.z) * t,
      };
    }
    return out;
  }

  public getTelemetry(): TelemetrySnapshot {
    const totalCells = this.cols * this.rows;
    const avgSolve =
      this.solveSamples.length > 0
        ? this.solveSamples.reduce((a, b) => a + b, 0) / this.solveSamples.length
        : 0;
    return {
      status: this.status,
      mode: this.mode,
      cols: this.cols,
      rows: this.rows,
      score: this.score,
      bestScore: this.bestScore,
      length: this.snake.length,
      totalCells,
      fillPercent: Math.round((this.snake.length / totalCells) * 1000) / 10,
      streak: this.streak,
      speed: this.speed,
      ticks: this.ticks,
      growthChargePercent: Math.round((this.growthPending % 1) * 100),
      fruitType: this.currentFruit.type,
      fruitLabel: this.currentFruit.label,
      fruitColor: this.currentFruit.color,
      fruitPoints: this.currentFruit.points,
      fruitGrowthPercent: this.currentFruit.growthPercent,
      fruitRare: Boolean(this.currentFruit.rare),
      eatenCounts: { ...this.eatenCounts },
      plannerState: this.plan.state,
      plannerReason: this.plan.reason,
      bfsLength: this.plan.bfsPath.length,
      tailPathLength: this.plan.tailPath.length,
      tailSafe: this.plan.tailSafe,
      reachableCount: this.plan.reachableCount,
      solveTimeMs: Math.round(this.plan.solveTimeMs * 100) / 100,
      avgSolveTimeMs: Math.round(avgSolve * 100) / 100,
      headSubCell: this.getInterpolatedHead(),
      heading: this.heading,
      hasBonusOrb: this.bonusOrb !== null,
      bonusFruitLabel: this.bonusOrb
        ? (FRUIT_TYPES.find((f) => f.type === this.bonusOrb!.fruitType)?.label ?? 'Watermelon')
        : '',
      bonusTimeLeft: this.bonusOrb ? Math.max(0, Math.round(this.bonusOrb.remaining * 10) / 10) : 0,
      lastEvent: this.lastEvent,
      calibration: {
        gridWidth: this.cols,
        gridHeight: this.rows,
        boardHexA: '#4f8f32',
        boardHexB: '#58993a',
        snakeHex: '#2f7d32',
        foodHex: this.currentFruit.color,
      },
    };
  }
}
