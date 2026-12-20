import { beforeAll, describe, expect, it } from 'vitest';
import { turnRelative } from './types';

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  clear(): void {
    this.values.clear();
  }
}

let SnakeEngine: typeof import('./engine').SnakeEngine;

beforeAll(async () => {
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: new MemoryStorage() },
    configurable: true,
  });
  ({ SnakeEngine } = await import('./engine'));
});

describe('SnakeEngine', () => {
  it('supports pausing and resuming', () => {
    const engine = new SnakeEngine(12, 12);

    engine.togglePause();
    expect(engine.status).toBe('paused');

    engine.togglePause();
    expect(engine.status).toBe('running');
  });

  it('waits for a manual direction before moving from a safe starting position', () => {
    const engine = new SnakeEngine(12, 12);
    engine.reset('manual');

    expect(engine.snake[0]).toEqual({ x: 6, z: 6 });
    expect(engine.heading).toBe('RIGHT');

    for (let i = 0; i < 10; i++) engine.update(0.05);
    expect(engine.ticks).toBe(0);
    expect(engine.status).toBe('running');

    engine.queueDirection('UP');
    engine.update(0.05);
    engine.update(0.05);

    expect(engine.ticks).toBe(1);
    expect(engine.heading).toBe('UP');
    expect(engine.snake[0]).toEqual({ x: 6, z: 5 });
    expect(engine.status).toBe('running');
  });

  it('validates rapid turns against the last queued direction', () => {
    const engine = new SnakeEngine(12, 12);
    engine.reset('manual');
    engine.queueDirection('UP');
    engine.queueDirection('DOWN'); // Opposite the pending turn.
    engine.queueDirection('LEFT'); // Valid after UP.
    engine.queueDirection('DOWN'); // Queue is already full.
    engine.update(0.05);
    engine.update(0.05);
    expect(engine.heading).toBe('UP');
    engine.update(0.05);
    engine.update(0.05);
    expect(engine.heading).toBe('LEFT');
    expect(engine.status).toBe('running');
  });

  it('applies consecutive chase turns relative to the queued heading', () => {
    const engine = new SnakeEngine(12, 12);
    engine.reset('manual');
    engine.queueDirection(turnRelative(engine.steeringHeading, 'left'));
    engine.queueDirection(turnRelative(engine.steeringHeading, 'left'));
    expect(engine.steeringHeading).toBe('LEFT');
    engine.update(0.05);
    engine.update(0.05);
    engine.update(0.05);
    engine.update(0.05);
    expect(engine.heading).toBe('LEFT');
    expect(engine.status).toBe('running');
  });

  it('changes grid size and resets with a valid snake', () => {
    const engine = new SnakeEngine(16, 16);

    engine.setGridSize(12, 12);

    expect(engine.cols).toBe(12);
    expect(engine.rows).toBe(12);
    expect(engine.snake).toHaveLength(4);
    expect(engine.status).toBe('running');
  });

  it('updates score and length after eating', () => {
    const events: string[] = [];
    const engine = new SnakeEngine(12, 12, (event) => events.push(event.type));
    engine.setSpeed(30);
    engine.food = { x: engine.snake[0].x + 1, z: engine.snake[0].z };

    engine.update(1 / 30);

    expect(events).toContain('eat');
    expect(engine.score).toBeGreaterThan(0);
    expect(engine.snake).toHaveLength(5);
  });

  it('clamps invalid grid sizes to an even supported size', () => {
    const engine = new SnakeEngine(16, 16);

    engine.setGridSize(5, 29);

    expect(engine.cols).toBe(6);
    expect(engine.rows).toBe(28);
  });
});
