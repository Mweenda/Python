import {
  ChevronDown,
  ChevronUp,
  GraduationCap,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BoardTheme, CameraPreset, GameStatus, GRID_CONFIGS } from '../game/types';

interface ControlDockProps {
  status: GameStatus;
  cameraPreset: CameraPreset;
  boardTheme: BoardTheme;
  speed: number;
  gridId: '12x12' | '16x16' | '20x20';
  isAiPlaying: boolean;
  muted: boolean;
  dockOpen: boolean;
  onTogglePause: () => void;
  onRestart: () => void;
  onCameraChange: (preset: CameraPreset) => void;
  onBoardThemeChange: (theme: BoardTheme) => void;
  onSpeedChange: (speed: number) => void;
  onGridChange: (gridId: '12x12' | '16x16' | '20x20') => void;
  onToggleAiCoach: () => void;
  onToggleMute: () => void;
  onToggleDock: () => void;
  onOpenHelp: () => void;
}

const CAMERAS: { id: CameraPreset; label: string; keyHint: string }[] = [
  { id: 'broadcast', label: '3D', keyHint: '1' },
  { id: 'chase', label: 'Close', keyHint: '2' },
  { id: 'top', label: 'Top', keyHint: '3' },
  { id: 'orbit', label: 'Free', keyHint: '4' },
];

const PACE_OPTIONS = [
  { label: 'Easy', speed: 7 },
  { label: 'Normal', speed: 10 },
  { label: 'Fast', speed: 15 },
] as const;

const SIZE_SHORT: Record<'12x12' | '16x16' | '20x20', string> = {
  '12x12': 'S',
  '16x16': 'M',
  '20x20': 'L',
};

const SIZE_TITLE: Record<'12x12' | '16x16' | '20x20', string> = {
  '12x12': 'Small board (12×12)',
  '16x16': 'Medium board (16×16)',
  '20x20': 'Large board (20×20)',
};

export function ControlDock({
  status,
  cameraPreset,
  boardTheme,
  speed,
  gridId,
  isAiPlaying,
  muted,
  dockOpen,
  onTogglePause,
  onRestart,
  onCameraChange,
  onBoardThemeChange,
  onSpeedChange,
  onGridChange,
  onToggleAiCoach,
  onToggleMute,
  onToggleDock,
  onOpenHelp,
}: ControlDockProps) {
  return (
    <div className="game-control-dock pointer-events-none absolute inset-x-0 flex flex-col items-center z-20 px-3">
      <button
        type="button"
        onClick={onToggleDock}
        aria-expanded={dockOpen}
        aria-label={dockOpen ? 'Hide controls' : 'Show controls'}
        className="pointer-events-auto liquid-glass-pill mb-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-medium text-[#2d3e2f] hover:text-[#1a331d] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
      >
        {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        <span>{dockOpen ? 'Hide' : 'Controls'}</span>
      </button>

      <div
        role="toolbar"
        aria-label="Game controls"
        className={`game-control-toolbar pointer-events-auto max-w-[960px] w-fit rounded-2xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 transition-all duration-200 ${
          dockOpen
            ? 'liquid-glass opacity-100 translate-y-0'
            : 'opacity-0 translate-y-5 pointer-events-none h-0 overflow-hidden py-0 border-0 shadow-none'
        }`}
      >
        {/* Play / Pause & Restart */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={status === 'running' ? 'Pause (Space)' : 'Play (Space)'}
            className="shadow-shadcn-btn inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#2f7d32] hover:bg-[#266929] text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c2b1e]"
          >
            {status === 'running' ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{status === 'paused' ? 'Resume' : 'Play'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onRestart}
            title="Restart (R)"
            aria-label="Restart game"
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-[#e8efe3] hover:bg-[#dce6d5] text-[#2d3e2f] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <span className="hidden sm:block h-5 w-px bg-[#d5dfd0]" aria-hidden="true" />

        {/* Live Surface: Grass / Wood */}
        <div
          role="group"
          aria-label="Board surface"
          className="flex items-center gap-0.5 p-1 rounded-lg bg-[#1c2b1e]/8 border border-white/40"
        >
          {(['grass', 'wood'] as const).map((t) => {
            const active = boardTheme === t;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={active}
                title={`Switch to ${t} surface`}
                onClick={() => onBoardThemeChange(t)}
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32] ${
                  active
                    ? 'bg-white text-[#1a331d] shadow-xs'
                    : 'text-[#4b5d4d] hover:text-[#1a331d]'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full shrink-0 border border-black/10"
                  style={{ backgroundColor: t === 'grass' ? '#539436' : '#8b5f3d' }}
                  aria-hidden="true"
                />
                <span>{t === 'grass' ? 'Grass' : 'Wood'}</span>
              </button>
            );
          })}
        </div>

        {/* Live Speed: Easy / Normal / Fast */}
        <div
          role="group"
          aria-label="Game speed"
          className="flex items-center gap-0.5 p-1 rounded-lg bg-[#1c2b1e]/8 border border-white/40"
        >
          {PACE_OPTIONS.map((opt) => {
            const active =
              speed === opt.speed ||
              (opt.label === 'Normal' && !PACE_OPTIONS.some((p) => p.speed === speed));
            return (
              <button
                key={opt.label}
                type="button"
                aria-pressed={active}
                title={`${opt.label} speed`}
                onClick={() => onSpeedChange(opt.speed)}
                className={`px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32] ${
                  active
                    ? 'bg-white text-[#1a331d] shadow-xs'
                    : 'text-[#4b5d4d] hover:text-[#1a331d]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Live Board Size: S / M / L */}
        <div
          role="group"
          aria-label="Board size"
          className="flex items-center gap-0.5 p-1 rounded-lg bg-[#1c2b1e]/8 border border-white/40"
        >
          {GRID_CONFIGS.map((cfg) => {
            const active = gridId === cfg.id;
            return (
              <button
                key={cfg.id}
                type="button"
                aria-pressed={active}
                title={SIZE_TITLE[cfg.id]}
                onClick={() => onGridChange(cfg.id)}
                className={`px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32] ${
                  active
                    ? 'bg-white text-[#1a331d] shadow-xs'
                    : 'text-[#4b5d4d] hover:text-[#1a331d]'
                }`}
              >
                {SIZE_SHORT[cfg.id]}
              </button>
            );
          })}
        </div>

        <span className="hidden md:block h-5 w-px bg-[#d5dfd0]" aria-hidden="true" />

        {/* Friendly Camera Views */}
        <div
          role="group"
          aria-label="Camera view"
          className="flex items-center gap-0.5 p-1 rounded-lg bg-[#1c2b1e]/8 border border-white/40"
        >
          {CAMERAS.map((c) => {
            const active = cameraPreset === c.id;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                title={`${c.label} view (${c.keyHint})`}
                onClick={() => onCameraChange(c.id)}
                className={`px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32] ${
                  active
                    ? 'bg-white text-[#1a331d] shadow-xs'
                    : 'text-[#4b5d4d] hover:text-[#1a331d]'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        {/* Simple Utilities */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={isAiPlaying}
            onClick={onToggleAiCoach}
            title={isAiPlaying ? 'Switch back to playing yourself' : 'Watch the AI play and learn'}
            className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32] ${
              isAiPlaying
                ? 'bg-[#e3f1e4] text-[#1a521d] border border-[#96c498]'
                : 'bg-[#e8efe3] hover:bg-[#dce6d5] text-[#2d3e2f]'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5 text-[#2f7d32]" />
            <span>{isAiPlaying ? 'Watching AI' : 'Learn AI'}</span>
          </button>

          <button
            type="button"
            aria-pressed={muted}
            onClick={onToggleMute}
            title="Sound on/off (M)"
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-[#e8efe3] hover:bg-[#dce6d5] text-[#2d3e2f] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            title="How to play (?)"
            aria-label="How to play"
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-[#e8efe3] hover:bg-[#dce6d5] text-[#2d3e2f] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
