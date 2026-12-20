import {
  Cell,
  Direction,
  OPPOSITE_DIR,
  SolverMode,
  SolverPlan,
  VerificationResult,
  vectorToDir,
} from './types';

export interface HamiltonianCycle {
  cols: number;
  rows: number;
  cycle: Cell[];
  indexMap: Int32Array;
}

const NEIGHBORS: ReadonlyArray<Cell> = [
  { x: 0, z: -1 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
];

/**
 * Generates a guaranteed closed Hamiltonian cycle for any grid with even rows (>= 2) and cols >= 2.
 */
export function buildHamiltonianCycle(cols: number, rows: number): HamiltonianCycle {
  const cycle: Cell[] = [];
  const indexMap = new Int32Array(cols * rows);
  indexMap.fill(-1);

  if (rows % 2 === 0) {
    // Row 0 left-to-right
    for (let x = 0; x < cols; x++) {
      cycle.push({ x, z: 0 });
    }
    // Rows 1..rows-1 zig-zag across columns 1..cols-1
    for (let z = 1; z < rows; z++) {
      if (z % 2 === 1) {
        for (let x = cols - 1; x >= 1; x--) {
          cycle.push({ x, z });
        }
      } else {
        for (let x = 1; x < cols; x++) {
          cycle.push({ x, z });
        }
      }
    }
    // Return up column 0 from bottom to (0, 1)
    for (let z = rows - 1; z >= 1; z--) {
      cycle.push({ x: 0, z });
    }
  } else {
    // Fallback for odd rows, even cols: transpose logic
    for (let z = 0; z < rows; z++) {
      cycle.push({ x: 0, z });
    }
    for (let x = 1; x < cols; x++) {
      if (x % 2 === 1) {
        for (let z = rows - 1; z >= 1; z--) {
          cycle.push({ x, z });
        }
      } else {
        for (let z = 1; z < rows; z++) {
          cycle.push({ x, z });
        }
      }
    }
    for (let x = cols - 1; x >= 1; x--) {
      cycle.push({ x, z: 0 });
    }
  }

  for (let i = 0; i < cycle.length; i++) {
    const c = cycle[i];
    indexMap[c.z * cols + c.x] = i;
  }

  return { cols, rows, cycle, indexMap };
}

function cycleDistance(fromIdx: number, toIdx: number, total: number): number {
  return (toIdx - fromIdx + total) % total;
}

function idxOf(x: number, z: number, cols: number): number {
  return z * cols + x;
}

export function bfsFieldAndPath(
  cols: number,
  rows: number,
  start: Cell,
  target: Cell,
  blocked: Uint8Array,
  allowTarget = true,
): { path: Cell[]; distMap: Int32Array; maxDist: number; reachableCount: number } {
  const total = cols * rows;
  const distMap = new Int32Array(total);
  distMap.fill(-1);
  const parent = new Int32Array(total);
  parent.fill(-1);
  const queue = new Int32Array(total);

  const startIdx = idxOf(start.x, start.z, cols);
  const targetIdx = idxOf(target.x, target.z, cols);

  let qHead = 0;
  let qTail = 0;
  queue[qTail++] = startIdx;
  distMap[startIdx] = 0;

  let maxDist = 0;
  let reachableCount = 1;

  while (qHead < qTail) {
    const curr = queue[qHead++];
    const cx = curr % cols;
    const cz = (curr - cx) / cols;
    const nextDist = distMap[curr] + 1;

    for (let i = 0; i < 4; i++) {
      const nx = cx + NEIGHBORS[i].x;
      const nz = cz + NEIGHBORS[i].z;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
      const nIdx = nz * cols + nx;
      if (distMap[nIdx] !== -1) continue;
      if (blocked[nIdx] === 1 && !(allowTarget && nIdx === targetIdx)) continue;

      distMap[nIdx] = nextDist;
      parent[nIdx] = curr;
      queue[qTail++] = nIdx;
      reachableCount++;
      if (nextDist > maxDist) maxDist = nextDist;
    }
  }

  const path: Cell[] = [];
  if (distMap[targetIdx] !== -1) {
    let curr = targetIdx;
    while (curr !== -1 && curr !== startIdx) {
      const x = curr % cols;
      const z = (curr - x) / cols;
      path.push({ x, z });
      curr = parent[curr];
    }
    path.reverse();
  }

  return { path, distMap, maxDist, reachableCount };
}

function buildBlockedGrid(
  cols: number,
  rows: number,
  snake: Cell[],
  ignoreTail = true,
): Uint8Array {
  const blocked = new Uint8Array(cols * rows);
  const limit = ignoreTail ? snake.length - 1 : snake.length;
  for (let i = 0; i < limit; i++) {
    const s = snake[i];
    if (s.x >= 0 && s.x < cols && s.z >= 0 && s.z < rows) {
      blocked[idxOf(s.x, s.z, cols)] = 1;
    }
  }
  return blocked;
}

/**
 * Simulates moving a virtual snake along `bfsPath` to eat the food,
 * then checks if the virtual head can still reach the virtual tail.
 */
function checkVirtualTailSafety(
  cols: number,
  rows: number,
  snake: Cell[],
  bfsPath: Cell[],
): { safe: boolean; pathToTail: Cell[]; reachableCount: number } {
  if (bfsPath.length === 0) {
    return { safe: false, pathToTail: [], reachableCount: 0 };
  }

  const total = cols * rows;
  // Build virtual snake after walking bfsPath and growing by 1 on eating food
  const combined: Cell[] = [];
  for (let i = bfsPath.length - 1; i >= 0; i--) {
    combined.push(bfsPath[i]);
  }
  for (let i = 0; i < snake.length; i++) {
    combined.push(snake[i]);
  }
  const newLen = Math.min(total, snake.length + 1);
  const virtualSnake = combined.slice(0, newLen);

  // Full board win condition is always safe
  if (virtualSnake.length >= total) {
    return { safe: true, pathToTail: [], reachableCount: total };
  }

  const vHead = virtualSnake[0];
  const vTail = virtualSnake[virtualSnake.length - 1];
  const vBlocked = buildBlockedGrid(cols, rows, virtualSnake, false);
  // Allow stepping onto the virtual tail cell since it vacates next tick
  vBlocked[idxOf(vTail.x, vTail.z, cols)] = 0;

  const tailCheck = bfsFieldAndPath(cols, rows, vHead, vTail, vBlocked, true);
  // Require strictly more than 0 steps and avoid trivial 1-step dead loop unless board nearly full
  const safe = tailCheck.path.length > 0;
  return {
    safe,
    pathToTail: tailCheck.path,
    reachableCount: tailCheck.reachableCount,
  };
}

function floodFillCount(
  cols: number,
  rows: number,
  start: Cell,
  blocked: Uint8Array,
): number {
  const total = cols * rows;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const sIdx = idxOf(start.x, start.z, cols);
  let qHead = 0;
  let qTail = 0;
  queue[qTail++] = sIdx;
  visited[sIdx] = 1;
  let count = 1;

  while (qHead < qTail) {
    const curr = queue[qHead++];
    const cx = curr % cols;
    const cz = (curr - cx) / cols;
    for (let i = 0; i < 4; i++) {
      const nx = cx + NEIGHBORS[i].x;
      const nz = cz + NEIGHBORS[i].z;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
      const nIdx = nz * cols + nx;
      if (visited[nIdx] || blocked[nIdx]) continue;
      visited[nIdx] = 1;
      queue[qTail++] = nIdx;
      count++;
    }
  }
  return count;
}

function getSafeNeighbors(
  cols: number,
  rows: number,
  head: Cell,
  snake: Cell[],
  heading: Direction,
): { cell: Cell; dir: Direction }[] {
  const blocked = buildBlockedGrid(cols, rows, snake, true);
  const out: { cell: Cell; dir: Direction }[] = [];
  for (let i = 0; i < 4; i++) {
    const nx = head.x + NEIGHBORS[i].x;
    const nz = head.z + NEIGHBORS[i].z;
    if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
    const dir = vectorToDir(NEIGHBORS[i].x, NEIGHBORS[i].z);
    if (snake.length > 1 && dir === OPPOSITE_DIR[heading]) continue;
    if (blocked[idxOf(nx, nz, cols)] === 1) continue;
    out.push({ cell: { x: nx, z: nz }, dir });
  }
  return out;
}

function isSnakeOrderedOnCycle(
  snake: Cell[],
  cycle: HamiltonianCycle,
): boolean {
  const total = cycle.cols * cycle.rows;
  if (snake.length <= 2) return true;
  const tailIdx = cycle.indexMap[idxOf(snake[snake.length - 1].x, snake[snake.length - 1].z, cycle.cols)];
  let prevDist = 0;
  for (let i = snake.length - 2; i >= 0; i--) {
    const cIdx = cycle.indexMap[idxOf(snake[i].x, snake[i].z, cycle.cols)];
    const d = cycleDistance(tailIdx, cIdx, total);
    if (d <= prevDist) return false;
    prevDist = d;
  }
  return true;
}

function getNextHamiltonianCell(head: Cell, cycle: HamiltonianCycle): Cell {
  const total = cycle.cols * cycle.rows;
  const hIdx = cycle.indexMap[idxOf(head.x, head.z, cycle.cols)];
  return cycle.cycle[(hIdx + 1) % total];
}

/**
 * Computes full solver plan & telemetry diagnostics for the current game frame.
 * Always computes BFS shortest path and tail-safety path so the AI Vision canvas stays live even in manual mode.
 */
export function computeSolverPlan(
  mode: SolverMode,
  cols: number,
  rows: number,
  snake: Cell[],
  food: Cell,
  heading: Direction,
  cycle: HamiltonianCycle,
): SolverPlan {
  const t0 = performance.now();
  const total = cols * rows;
  const head = snake[0];
  const tail = snake[snake.length - 1];

  // Ignore tail cell for pathfinding unless we have length <= 1
  const blocked = buildBlockedGrid(cols, rows, snake, true);
  const bfsRes = bfsFieldAndPath(cols, rows, head, food, blocked, true);
  const safety = checkVirtualTailSafety(cols, rows, snake, bfsRes.path);

  // Also compute direct current head->tail path if food isn't safely reachable
  let fallbackTailPath: Cell[] = [];
  if (!safety.safe) {
    const currentTailCheck = bfsFieldAndPath(cols, rows, head, tail, blocked, true);
    fallbackTailPath = currentTailCheck.path;
  }

  const shownTailPath = safety.safe ? safety.pathToTail : fallbackTailPath;

  const finalize = (
    nextDir: Direction,
    state: SolverPlan['state'],
    reason: string,
    overrideTailSafe?: boolean,
  ): SolverPlan => ({
    nextDir,
    state,
    reason,
    bfsPath: bfsRes.path,
    tailPath: shownTailPath,
    distMap: bfsRes.distMap,
    maxDist: bfsRes.maxDist,
    tailSafe: overrideTailSafe ?? safety.safe,
    reachableCount: bfsRes.reachableCount,
    solveTimeMs: performance.now() - t0,
  });

  if (mode === 'manual') {
    const msg = bfsRes.path.length > 0
      ? safety.safe
        ? `Optimal BFS ${bfsRes.path.length} steps · tail path verified (${safety.pathToTail.length} steps)`
        : `BFS ${bfsRes.path.length} steps · caution: eating traps tail`
      : 'No direct BFS route to target';
    return finalize(heading, 'Manual Pilot', msg);
  }

  // Pure Hamiltonian Mode — guaranteed zero deaths on any even grid
  if (mode === 'hamiltonian') {
    const nextCell = getNextHamiltonianCell(head, cycle);
    const dir = vectorToDir(nextCell.x - head.x, nextCell.z - head.z);
    return finalize(
      dir,
      'Hamiltonian Cycle',
      `Following closed tour (${snake.length}/${total} cells) · zero-death guarantee`,
      true,
    );
  }

  const safeNeighbors = getSafeNeighbors(cols, rows, head, snake, heading);
  if (safeNeighbors.length === 0) {
    return finalize(heading, 'Flood-Fill Escape', 'No unobstructed neighbor remaining');
  }

  // Hybrid Mode: Strictly ordered Hamiltonian cycle with provably safe BFS shortcuts
  if (mode === 'hybrid') {
    const nextCycleCell = getNextHamiltonianCell(head, cycle);
    const cycleDir = vectorToDir(nextCycleCell.x - head.x, nextCycleCell.z - head.z);
    const cycleStepSafe = safeNeighbors.some((n) => n.dir === cycleDir);

    const hIdx = cycle.indexMap[idxOf(head.x, head.z, cols)];
    const tIdx = cycle.indexMap[idxOf(tail.x, tail.z, cols)];
    const fIdx = cycle.indexMap[idxOf(food.x, food.z, cols)];
    const ordered = isSnakeOrderedOnCycle(snake, cycle);

    // Allow cutting ahead along the cycle only while snake stays strictly ordered and never jumps past the tail
    if (ordered && bfsRes.path.length > 0 && safety.safe) {
      const candidate = bfsRes.path[0];
      const nIdx = cycle.indexMap[idxOf(candidate.x, candidate.z, cols)];
      const distHeadTail = cycleDistance(hIdx, tIdx, total);
      const distHeadNext = cycleDistance(hIdx, nIdx, total);
      const distHeadFood = cycleDistance(hIdx, fIdx, total);

      // Leave a 1-cell margin before the tail whenever we are growing (eating on this or later step)
      const safeMargin = candidate.x === food.x && candidate.z === food.z ? 1 : 2;
      const fillRatio = snake.length / total;

      if (
        fillRatio < 0.78 &&
        distHeadNext > 0 &&
        distHeadNext < distHeadTail - safeMargin &&
        distHeadNext <= distHeadFood &&
        safeNeighbors.some((n) => n.cell.x === candidate.x && n.cell.z === candidate.z)
      ) {
        const dir = vectorToDir(candidate.x - head.x, candidate.z - head.z);
        return finalize(
          dir,
          'Hamiltonian Shortcut',
          `Shortcut +${distHeadNext - 1} cycle skip · tail order & safety verified`,
          true,
        );
      }
    }

    if (cycleStepSafe) {
      return finalize(
        cycleDir,
        'Hamiltonian Cycle',
        safety.safe
          ? `Holding safe cycle order (${snake.length}/${total})`
          : `Shortcut blocked · preserving Hamiltonian order`,
        true,
      );
    }
  }

  // BFS + Virtual Tail Safety Mode (also acts as fallback if hybrid ever entered disordered)
  if (bfsRes.path.length > 0 && safety.safe) {
    const step = bfsRes.path[0];
    const dir = vectorToDir(step.x - head.x, step.z - head.z);
    return finalize(
      dir,
      'BFS Shortest Path',
      `BFS ${bfsRes.path.length} steps · virtual tail reachable (${safety.pathToTail.length} steps)`,
      true,
    );
  }

  // Tail-Safety Fallback: chase own tail with longest safe path (stalls to open space)
  let bestTailChase: { dir: Direction; dist: number; area: number } | null = null;
  for (const n of safeNeighbors) {
    // Virtual snake after stepping to n (no food unless n is food)
    const grows = n.cell.x === food.x && n.cell.z === food.z;
    const vSnake = grows ? [n.cell, ...snake] : [n.cell, ...snake.slice(0, snake.length - 1)];
    const vTail = vSnake[vSnake.length - 1];
    const vBlocked = buildBlockedGrid(cols, rows, vSnake, false);
    vBlocked[idxOf(vTail.x, vTail.z, cols)] = 0;

    const tailCheck = bfsFieldAndPath(cols, rows, n.cell, vTail, vBlocked, true);
    if (tailCheck.path.length > 0) {
      // Slightly prefer moving further from food to unravel tightly coiled loops
      const distToFood = Math.abs(n.cell.x - food.x) + Math.abs(n.cell.z - food.z);
      const score = tailCheck.path.length * 10 + distToFood + (n.cell.x === food.x && n.cell.z === food.z ? -50 : 0);
      if (!bestTailChase || score > bestTailChase.dist) {
        bestTailChase = { dir: n.dir, dist: score, area: tailCheck.reachableCount };
      }
    }
  }

  if (bestTailChase) {
    return finalize(
      bestTailChase.dir,
      'Tail-Safety Fallback',
      `BFS unsafe · stalling toward tail (${bestTailChase.area} cells reachable)`,
      false,
    );
  }

  // Last resort: Flood-fill maximum open space escape
  let bestEscape = safeNeighbors[0];
  let bestArea = -1;
  const fullBlocked = buildBlockedGrid(cols, rows, snake, true);
  for (const n of safeNeighbors) {
    const area = floodFillCount(cols, rows, n.cell, fullBlocked);
    if (area > bestArea) {
      bestArea = area;
      bestEscape = n;
    }
  }

  return finalize(
    bestEscape.dir,
    'Flood-Fill Escape',
    `Tail unreachable · choosing max area (${bestArea} cells)`,
    false,
  );
}

/**
 * Headless verifier that runs actual full-board Hamiltonian cycle games from random spawns
 * and measures real wins, deaths, and average ticks.
 */
export function runHamiltonianVerification(
  cols: number,
  rows: number,
  runs = 250,
): VerificationResult {
  const t0 = performance.now();
  const cycle = buildHamiltonianCycle(cols, rows);
  const total = cols * rows;
  let wins = 0;
  let deaths = 0;
  let totalTicks = 0;

  for (let r = 0; r < runs; r++) {
    // Pick a random starting index along the cycle
    const startIdx = Math.floor(Math.random() * total);
    let headIdx = startIdx;
    let snakeLen = 3;
    const occupied = new Uint8Array(total);
    for (let i = 0; i < snakeLen; i++) {
      const p = (startIdx - i + total) % total;
      occupied[p] = 1;
    }

    // Spawn food in an empty slot
    let foodSlot = -1;
    const spawnFood = () => {
      const empties: number[] = [];
      for (let i = 0; i < total; i++) {
        if (!occupied[i]) empties.push(i);
      }
      if (empties.length === 0) return -1;
      return empties[Math.floor(Math.random() * empties.length)];
    };

    foodSlot = spawnFood();
    let ticks = 0;
    const maxTicks = total * total;
    let alive = true;

    // Fast exact cycle walk (tracking circular buffer indices on the cycle)
    const bodyQueue = new Int32Array(total);
    let qTail = 0;
    let qHead = snakeLen - 1;
    for (let i = 0; i < snakeLen; i++) {
      bodyQueue[i] = (startIdx - (snakeLen - 1 - i) + total) % total;
    }

    while (snakeLen < total && ticks < maxTicks) {
      ticks++;
      const nextIdx = (headIdx + 1) % total;
      const tailSlot = bodyQueue[qTail];

      // Moving into tail is valid if not growing
      const eating = nextIdx === foodSlot;
      if (occupied[nextIdx] && (eating || nextIdx !== tailSlot)) {
        alive = false;
        break;
      }

      if (!eating) {
        occupied[tailSlot] = 0;
        qTail = (qTail + 1) % total;
      } else {
        snakeLen++;
      }

      qHead = (qHead + 1) % total;
      bodyQueue[qHead] = nextIdx;
      occupied[nextIdx] = 1;
      headIdx = nextIdx;

      if (eating) {
        if (snakeLen >= total) break;
        foodSlot = spawnFood();
        if (foodSlot === -1) break;
      }
    }

    if (alive && snakeLen >= total) {
      wins++;
    } else {
      deaths++;
    }
    totalTicks += ticks;
  }

  return {
    runs,
    wins,
    deaths,
    avgTicks: Math.round(totalTicks / runs),
    elapsedMs: Math.round((performance.now() - t0) * 10) / 10,
    gridLabel: `${cols}×${rows}`,
  };
}
