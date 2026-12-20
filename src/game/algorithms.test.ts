import { describe, expect, it } from 'vitest';
import {
  bfsFieldAndPath,
  buildHamiltonianCycle,
  computeSolverPlan,
  runHamiltonianVerification,
} from './algorithms';

describe('Hamiltonian cycle construction', () => {
  it.each([
    [12, 12],
    [16, 16],
    [20, 20],
  ])('covers every cell exactly once on a %ix%i grid', (cols, rows) => {
    const cycle = buildHamiltonianCycle(cols, rows);

    expect(cycle.cycle).toHaveLength(cols * rows);
    expect(new Set(cycle.cycle.map((cell) => `${cell.x},${cell.z}`)).size).toBe(cols * rows);

    for (const cell of cycle.cycle) {
      expect(cell.x).toBeGreaterThanOrEqual(0);
      expect(cell.x).toBeLessThan(cols);
      expect(cell.z).toBeGreaterThanOrEqual(0);
      expect(cell.z).toBeLessThan(rows);
    }

    for (let i = 0; i < cycle.cycle.length; i++) {
      const current = cycle.cycle[i];
      const next = cycle.cycle[(i + 1) % cycle.cycle.length];
      const distance = Math.abs(current.x - next.x) + Math.abs(current.z - next.z);
      expect(distance).toBe(1);
    }
  });
});

describe('BFS pathfinding', () => {
  it('finds a shortest path around occupied cells', () => {
    const blocked = new Uint8Array(25);
    blocked[1 * 5 + 2] = 1;
    blocked[2 * 5 + 2] = 1;
    blocked[3 * 5 + 2] = 1;

    const result = bfsFieldAndPath(
      5,
      5,
      { x: 1, z: 2 },
      { x: 4, z: 2 },
      blocked,
      true,
    );

    expect(result.path.length).toBeGreaterThan(0);
    expect(result.path[result.path.length - 1]).toEqual({ x: 4, z: 2 });
  });

  it('returns no path when the target is completely sealed off', () => {
    const blocked = new Uint8Array(9);
    for (let i = 0; i < 9; i++) blocked[i] = i === 0 ? 0 : 1;

    const result = bfsFieldAndPath(
      3,
      3,
      { x: 0, z: 0 },
      { x: 2, z: 2 },
      blocked,
      true,
    );

    expect(result.path).toEqual([]);
  });
});

describe('solver planning', () => {
  it('keeps Hamiltonian mode on the next cycle cell', () => {
    const cycle = buildHamiltonianCycle(12, 12);
    const snake = [
      cycle.cycle[3],
      cycle.cycle[2],
      cycle.cycle[1],
      cycle.cycle[0],
    ];

    const plan = computeSolverPlan(
      'hamiltonian',
      12,
      12,
      snake,
      { x: 8, z: 8 },
      'RIGHT',
      cycle,
    );

    expect(plan.nextDir).toBe('RIGHT');
    expect(plan.state).toBe('Hamiltonian Cycle');
  });

  it('returns a small complete verifier result', () => {
    const result = runHamiltonianVerification(12, 12, 5);

    expect(result.runs).toBe(5);
    expect(result.wins + result.deaths).toBe(5);
    expect(result.avgTicks).toBeGreaterThanOrEqual(0);
  });
});
