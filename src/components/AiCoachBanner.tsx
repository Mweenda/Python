import { Lightbulb, Map as MapIcon, Play } from 'lucide-react';
import { TelemetrySnapshot } from '../game/types';

interface AiCoachBannerProps {
  telemetry: TelemetrySnapshot;
  inspectorOpen: boolean;
  onTakeControl: () => void;
  onToggleMap: () => void;
}

function getFriendlyTip(telemetry: TelemetrySnapshot): { headline: string; detail: string } {
  if (telemetry.hasBonusOrb) {
    return {
      headline: `Rare Watermelon spotted (+${telemetry.bonusTimeLeft.toFixed(0)}s left)!`,
      detail: 'Try grabbing bonus fruit before it disappears for a huge point jump.',
    };
  }

  if (telemetry.fruitRare) {
    return {
      headline: `Chasing a rare Watermelon (+${telemetry.fruitPoints} pts)`,
      detail: 'It makes the snake grow a lot longer, so leave yourself extra room to turn.',
    };
  }

  if (telemetry.plannerState === 'Tail-Safety Fallback' || telemetry.plannerState === 'Flood-Fill Escape') {
    return {
      headline: 'Taking a careful detour first',
      detail: 'Going straight for the fruit right now would box the snake in. Stay near open space!',
    };
  }

  if (telemetry.plannerState === 'Hamiltonian Cycle') {
    if (telemetry.fillPercent >= 45) {
      return {
        headline: 'Board is getting crowded — following a safe loop',
        detail: 'When your snake gets long, weave calmly along the edges and follow your own tail.',
      };
    }
    return {
      headline: 'Keeping a safe path open',
      detail: 'Always check where your tail is going before cutting across the middle.',
    };
  }

  if (telemetry.bfsLength > 0 && telemetry.bfsLength <= 4) {
    return {
      headline: `Lining up for the ${telemetry.fruitLabel} (+${telemetry.fruitPoints} pts)`,
      detail: `Turn early so you don't overshoot — ${telemetry.fruitLabel} gives ${telemetry.fruitGrowthPercent}% growth.`,
    };
  }

  return {
    headline: `Heading to the ${telemetry.fruitLabel} (+${telemetry.fruitPoints} pts)`,
    detail: 'Press any Arrow key or WASD anytime to jump in and take over.',
  };
}

export function AiCoachBanner({
  telemetry,
  inspectorOpen,
  onTakeControl,
  onToggleMap,
}: AiCoachBannerProps) {
  const tip = getFriendlyTip(telemetry);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto liquid-glass-dark absolute top-[102px] md:top-3 left-1/2 -translate-x-1/2 z-20 w-[min(94%,480px)] rounded-xl px-4 py-2.5 flex items-center gap-3 text-[#f7f2e6]"
    >
      <div className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#649837]/30 text-[#d8f0be]">
        <Lightbulb className="h-4 w-4" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-[#fdf9f0] truncate">
          {tip.headline}
        </div>
        <div className="text-[11px] text-[#e5decb] leading-snug">
          {tip.detail}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMap}
          aria-pressed={inspectorOpen}
          title={inspectorOpen ? 'Hide path map' : 'Show path map'}
          className={`inline-flex h-8 items-center gap-1 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9e3a8] ${
            inspectorOpen
              ? 'bg-[#649837]/50 text-[#f5fde9]'
              : 'bg-white/10 text-[#f2ecdd] hover:bg-white/20'
          }`}
        >
          <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Map</span>
        </button>

        <button
          type="button"
          onClick={onTakeControl}
          className="inline-flex h-8 items-center gap-1 px-3 rounded-md bg-[#5e8f34] hover:bg-[#507a2c] text-white text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f7f2e6]"
        >
          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
          <span>My Turn</span>
        </button>
      </div>
    </div>
  );
}
