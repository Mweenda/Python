import { GraduationCap, LogIn, LogOut, Play, Trophy, User } from 'lucide-react';
import { PlayerProgress } from '../game/cloudProgress';
import { BoardTheme, FRUIT_TYPES, GRID_CONFIGS } from '../game/types';

interface LandingOverlayProps {
  gridId: '12x12' | '16x16' | '20x20';
  speed: number;
  boardTheme: BoardTheme;
  bestScore: number;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  progress: PlayerProgress | null;
  onGridChange: (gridId: '12x12' | '16x16' | '20x20') => void;
  onSpeedChange: (speed: number) => void;
  onBoardThemeChange: (theme: BoardTheme) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenAccount: () => void;
  onStartGame: () => void;
  onLearnWithAi: () => void;
}

const PACE_OPTIONS = [
  { label: 'Easy', speed: 7 },
  { label: 'Normal', speed: 10 },
  { label: 'Fast', speed: 15 },
] as const;

const GRID_LABELS: Record<'12x12' | '16x16' | '20x20', string> = {
  '12x12': 'Small',
  '16x16': 'Medium',
  '20x20': 'Large',
};

export function LandingOverlay({
  gridId,
  speed,
  boardTheme,
  bestScore,
  authReady,
  signingIn,
  authError,
  progress,
  onGridChange,
  onSpeedChange,
  onBoardThemeChange,
  onSignIn,
  onSignOut,
  onOpenAccount,
  onStartGame,
  onLearnWithAi,
}: LandingOverlayProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-end justify-center md:items-center md:justify-start p-4 md:pl-8 lg:pl-12 pointer-events-none overflow-y-auto">
      <section
        aria-labelledby="landing-title"
        className="mobile-viewport-card pointer-events-auto liquid-glass w-full max-w-[332px] rounded-2xl px-6 py-6 md:py-7 text-center"
      >
        <h1
          id="landing-title"
          className="font-display text-4xl font-bold tracking-tight text-[#1a331d]"
        >
          Python
        </h1>
        <p className="mt-0.5 text-sm font-medium text-[#2f7d32]">
          A Snake Game
        </p>

        {/* Signed-in account summary or simple high score */}
        {progress ? (
          <div className="mt-3 flex items-center justify-center gap-2.5 text-xs text-[#2d3e2f]">
            <button
              type="button"
              onClick={onOpenAccount}
              className="inline-flex items-center gap-1 font-medium text-[#1a331d] hover:text-[#2f7d32] transition-colors cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
            >
              <User className="h-3.5 w-3.5 text-[#2f7d32]" aria-hidden="true" />
              <span>{progress.displayName}</span>
            </button>
            <span aria-hidden="true" className="text-[#a3b59c]">·</span>
            <span className="font-mono tabular-nums text-[#2f7d32] font-medium">
              Best {bestScore.toLocaleString()}
            </span>
            <span aria-hidden="true" className="text-[#a3b59c]">·</span>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              className="inline-flex items-center gap-1 text-[#5a6c5c] hover:text-[#1a331d] transition-colors cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        ) : bestScore > 0 ? (
          <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#2f7d32]">
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-mono tabular-nums">Best {bestScore.toLocaleString()}</span>
          </div>
        ) : null}

        {/* Big clear primary actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onStartGame}
            className="shadow-shadcn-btn inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2f7d32] px-5 text-sm font-semibold text-white transition-all hover:bg-[#266929] hover:-translate-y-px cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c2b1e]"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Play Game</span>
          </button>

          <button
            type="button"
            onClick={onLearnWithAi}
            className="shadow-shadcn-sm inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/60 bg-white/55 px-4 text-xs font-semibold text-[#1a331d] transition-all hover:bg-white/75 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
          >
            <GraduationCap className="h-4 w-4 text-[#2f7d32]" aria-hidden="true" />
            <span>How to Play · Watch AI</span>
          </button>
        </div>

        {/* Simple compact settings row */}
        <div className="mt-5 pt-4 border-t border-[#1c2b1e]/10 space-y-2.5 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#3b4e3d]">Board</span>
            <div role="group" aria-label="Board surface" className="flex gap-1">
              {(['grass', 'wood'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={boardTheme === t}
                  onClick={() => onBoardThemeChange(t)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                    boardTheme === t
                      ? 'bg-[#1a331d] text-white shadow-shadcn-sm'
                      : 'bg-white/50 text-[#2d3e2f] hover:bg-white/75 border border-white/50'
                  }`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full shrink-0 border border-black/15"
                    style={{ backgroundColor: t === 'grass' ? '#539436' : '#8b5f3d' }}
                    aria-hidden="true"
                  />
                  <span>{t === 'grass' ? 'Grass' : 'Wood'}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#3b4e3d]">Speed</span>
            <div role="group" aria-label="Game speed" className="flex gap-1">
              {PACE_OPTIONS.map((opt) => {
                const active =
                  speed === opt.speed ||
                  (opt.label === 'Normal' && !PACE_OPTIONS.some((p) => p.speed === speed));
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSpeedChange(opt.speed)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-[#1a331d] text-white shadow-shadcn-sm'
                        : 'bg-white/50 text-[#2d3e2f] hover:bg-white/75 border border-white/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#3b4e3d]">Size</span>
            <div role="group" aria-label="Board size" className="flex gap-1">
              {GRID_CONFIGS.map((cfg) => (
                <button
                  key={cfg.id}
                  type="button"
                  aria-pressed={gridId === cfg.id}
                  onClick={() => onGridChange(cfg.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                    gridId === cfg.id
                      ? 'bg-[#1a331d] text-white shadow-shadcn-sm'
                      : 'bg-white/50 text-[#2d3e2f] hover:bg-white/75 border border-white/50'
                  }`}
                >
                  {GRID_LABELS[cfg.id]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Simple fruit points strip */}
        <div className="mt-4 pt-3 border-t border-[#1c2b1e]/10 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10px] text-[#3b4e3d]">
          {FRUIT_TYPES.map((f) => (
            <span key={f.type} className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: f.rare ? '#e11d48' : f.color }}
                aria-hidden="true"
              />
              <span className={f.rare ? 'font-semibold text-[#be123c]' : ''}>
                {f.label} +{f.points}
              </span>
            </span>
          ))}
        </div>

        {/* Quiet Sign-in option for saving scores */}
        {!progress ? (
          <div className="mt-4">
            <button
              type="button"
              disabled={!authReady || signingIn}
              onClick={onSignIn}
              className="shadow-shadcn-sm inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/70 bg-white/65 px-3 text-[11px] font-medium text-[#2d3e2f] transition-all hover:bg-white/85 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
            >
              <LogIn className="h-3.5 w-3.5 text-[#2f7d32]" aria-hidden="true" />
              <span>{signingIn ? 'Signing in…' : 'Sign in to save your scores'}</span>
            </button>
          </div>
        ) : null}

        {authError ? (
          <p role="alert" className="mt-2 text-[11px] font-medium text-red-700">
            {authError}
          </p>
        ) : null}
      </section>
    </div>
  );
}
