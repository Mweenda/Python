import { FRUIT_TYPES, SolverMode, TelemetrySnapshot, VerificationResult } from '../game/types';

interface TelemetryPanelProps {
  telemetry: TelemetrySnapshot;
  verification: VerificationResult | null;
  verifying: boolean;
  onModeChange: (mode: SolverMode) => void;
  onRunVerification: (runs: number) => void;
}

const SOLVER_MODES: { id: SolverMode; label: string }[] = [
  { id: 'manual', label: 'Manual' },
  { id: 'bfs_tail', label: 'BFS+Tail' },
  { id: 'hamiltonian', label: 'Cycle' },
  { id: 'hybrid', label: 'Hybrid' },
];

export function TelemetryPanel({
  telemetry,
  verification,
  verifying,
  onModeChange,
  onRunVerification,
}: TelemetryPanelProps) {
  const fillPct = Math.min(100, Math.max(0, telemetry.fillPercent));

  const stateColor =
    telemetry.plannerState === 'BFS Shortest Path' ||
    telemetry.plannerState === 'Hamiltonian Shortcut'
      ? 'text-blue-700'
      : telemetry.plannerState === 'Hamiltonian Cycle'
        ? 'text-[#256b29]'
        : telemetry.plannerState === 'Tail-Safety Fallback' ||
            telemetry.plannerState === 'Flood-Fill Escape'
          ? 'text-amber-700'
          : 'text-[#1c2b1e]';

  return (
    <aside
      className="flex flex-col h-full w-full bg-[#f5f8f2] border-r border-[#d5dfd0] overflow-y-auto rail-scroll select-none text-[#1c2b1e]"
      aria-label="Live telemetry and solver state"
    >
      {/* Score & Coverage */}
      <div className="px-5 pt-4 pb-5 border-b border-[#d5dfd0]">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-medium text-[#4b5d4d]">Score</span>
          <span className="text-[11px] text-[#5a6c5c] font-mono tabular-nums">
            Best {telemetry.bestScore.toLocaleString()}
          </span>
        </div>
        <div className="mt-1 font-display text-3xl font-bold tracking-tight text-[#162418] tabular-nums">
          {telemetry.score.toLocaleString()}
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] mb-1.5">
            <span className="text-[#4b5d4d]">Board coverage</span>
            <span className="font-mono tabular-nums text-[#223324]">
              {telemetry.length}/{telemetry.totalCells} ({telemetry.fillPercent.toFixed(1)}%)
            </span>
          </div>
          <div
            className="h-1.5 w-full rounded-full bg-[#dde6d7] overflow-hidden"
            role="progressbar"
            aria-valuenow={fillPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Board coverage percentage"
          >
            <div
              className="h-full rounded-full transition-transform duration-200 origin-left bg-[#2f7d32]"
              style={{
                width: '100%',
                transform: `scaleX(${Math.max(0.02, fillPct / 100)})`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Pilot Mode Selector */}
      <div className="px-5 py-4 border-b border-[#d5dfd0]">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-medium text-[#4b5d4d]">Pilot mode</span>
          <span className="text-[11px] text-[#5a6c5c]">
            {telemetry.mode === 'manual' ? 'Keyboard / Swipe' : 'Autonomous'}
          </span>
        </div>
        <div
          role="group"
          aria-label="Pilot and solver mode"
          className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#e6ede1]"
        >
          {SOLVER_MODES.map((m) => {
            const active = telemetry.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                onClick={() => onModeChange(m.id)}
                className={`py-2 px-2 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32] ${
                  active
                    ? 'bg-white text-[#1c2b1e] shadow-xs'
                    : 'text-[#4b5d4d] hover:text-[#1c2b1e]'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fruit Eaten Tally & Perks */}
      <div className="px-5 py-3.5 border-b border-[#d5dfd0]">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-medium text-[#4b5d4d]">Fruit perks</span>
          <span className="text-[11px] text-[#5a6c5c]">
            Next: {telemetry.fruitLabel}
          </span>
        </div>
        <div className="space-y-1.5 text-xs">
          {FRUIT_TYPES.map((f) => (
            <div key={f.type} className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[#2d3e2f]">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: f.rare ? '#e11d48' : f.color }}
                />
                <span className={f.rare ? 'font-semibold text-[#be123c]' : ''}>{f.label}</span>
                <span className="text-[10px] font-mono text-[#6a7c6b]">
                  +{f.points} · {f.growthPercent}%
                </span>
              </span>
              <span className="font-mono tabular-nums text-[#1c2b1e] font-medium">
                {telemetry.eatenCounts[f.type]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Live Solver Telemetry */}
      <div className="px-5 py-4 border-b border-[#d5dfd0] space-y-2.5">
        <div className="text-xs font-medium text-[#4b5d4d]">Solver state</div>

        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-[#5a6c5c]">Planner</span>
          <span className={`font-medium text-right ${stateColor}`}>
            {telemetry.plannerState}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-[#5a6c5c]">Tail safety</span>
          <span
            className={`font-mono tabular-nums font-medium ${
              telemetry.tailSafe ? 'text-[#256b29]' : 'text-amber-700'
            }`}
          >
            {telemetry.tailSafe ? 'Verified' : 'Fallback'}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-[#5a6c5c]">Solve time</span>
          <span className="font-mono tabular-nums text-[#1c2b1e]">
            {telemetry.solveTimeMs.toFixed(2)} ms
            <span className="text-[#5a6c5c]"> · {telemetry.avgSolveTimeMs.toFixed(2)}</span>
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-[#5a6c5c]">BFS distance</span>
          <span className="font-mono tabular-nums text-[#1c2b1e]">
            {telemetry.bfsLength > 0 ? `${telemetry.bfsLength} steps` : 'Blocked'}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-[#5a6c5c]">Head sub-cell</span>
          <span className="font-mono tabular-nums text-[#1c2b1e]">
            ({telemetry.headSubCell.x.toFixed(2)}, {telemetry.headSubCell.z.toFixed(2)})
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-[#5a6c5c]">Heading / ticks</span>
          <span className="font-mono tabular-nums text-[#1c2b1e]">
            {telemetry.heading} · {telemetry.ticks.toLocaleString()}
          </span>
        </div>

        {telemetry.hasBonusOrb ? (
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-[#5a6c5c]">Rare {telemetry.bonusFruitLabel}</span>
            <span className="font-mono tabular-nums text-rose-700 font-medium">
              {telemetry.bonusTimeLeft.toFixed(1)}s left
            </span>
          </div>
        ) : null}
      </div>

      {/* Real Headless Cycle Verifier */}
      <div className="px-5 py-4 mt-auto">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-medium text-[#4b5d4d]">
            Hamiltonian proof
          </span>
          <span className="text-[11px] font-mono text-[#5a6c5c]">
            {telemetry.cols}×{telemetry.rows}
          </span>
        </div>
        <p className="text-xs text-[#5a6c5c] leading-relaxed mb-3.5">
          Runs full-board headless simulations using the closed cycle to confirm zero deaths.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={verifying}
            onClick={() => onRunVerification(200)}
            className="py-2 px-3 text-xs font-medium rounded-md border border-[#cfd9c8] bg-white hover:bg-[#edf2e9] text-[#1c2b1e] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
          >
            {verifying ? 'Running…' : 'Verify 200'}
          </button>
          <button
            type="button"
            disabled={verifying}
            onClick={() => onRunVerification(1000)}
            className="py-2 px-3 text-xs font-medium rounded-md bg-[#2f7d32] hover:bg-[#266929] text-white disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c2b1e]"
          >
            {verifying ? 'Running…' : 'Verify 1,000'}
          </button>
        </div>

        {verification ? (
          <div className="mt-3.5 pt-3 border-t border-[#d5dfd0] space-y-1.5 text-[11px] font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#5a6c5c]">Result ({verification.gridLabel})</span>
              <span className={verification.deaths === 0 ? 'text-[#256b29] font-medium' : 'text-red-700 font-medium'}>
                {verification.wins.toLocaleString()}/{verification.runs.toLocaleString()} wins
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5a6c5c]">Deaths</span>
              <span className="text-[#1c2b1e]">{verification.deaths}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5a6c5c]">Avg ticks · time</span>
              <span className="text-[#1c2b1e]">
                {verification.avgTicks.toLocaleString()} · {verification.elapsedMs} ms
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
