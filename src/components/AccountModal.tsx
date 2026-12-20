import { LogOut, Trash2, Trophy, X } from 'lucide-react';
import { PlayerProgress } from '../game/cloudProgress';
import { FRUIT_TYPES } from '../game/types';

interface AccountModalProps {
  progress: PlayerProgress;
  onClose: () => void;
  onSignOut: () => void;
  onDeleteProgress: () => void;
}

export function AccountModal({
  progress,
  onClose,
  onSignOut,
  onDeleteProgress,
}: AccountModalProps) {
  const fruitCounts: Record<string, number> = {
    banana: progress.bananaCount,
    orange: progress.orangeCount,
    apple: progress.appleCount,
    pineapple: progress.pineappleCount,
    watermelon: progress.watermelonCount,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      className="mobile-viewport-dialog fixed inset-0 z-50 flex justify-center bg-[#182216]/32 backdrop-blur-[6px]"
      onClick={onClose}
    >
      <div
        className="mobile-viewport-dialog-card liquid-glass w-full max-w-sm rounded-2xl p-6 text-[#1c2b1e]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#1c2b1e]/10">
          <div>
            <h2 id="account-modal-title" className="font-display text-lg font-bold text-[#1a331d]">
              {progress.displayName}
            </h2>
            <p className="text-[11px] text-[#5a6c5c]">
              Saved progress · {progress.gamesPlayed} {progress.gamesPlayed === 1 ? 'game' : 'games'} played
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="inline-flex items-center justify-center h-8 w-8 rounded-md text-[#4b5d4d] hover:text-[#1c2b1e] hover:bg-[#e6ede1] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#3b4e3d] mb-2">
              <Trophy className="w-3.5 h-3.5 text-[#2f7d32]" aria-hidden="true" />
              <span>Best Scores</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
              <div className="shadow-shadcn-sm rounded-lg border border-white/60 bg-white/55 py-2 px-2">
                <div className="text-[10px] text-[#4b5d4d]">Small</div>
                <div className="text-sm font-semibold text-[#1a331d]">
                  {progress.bestScore12.toLocaleString()}
                </div>
              </div>
              <div className="shadow-shadcn-sm rounded-lg border border-white/60 bg-white/55 py-2 px-2">
                <div className="text-[10px] text-[#4b5d4d]">Medium</div>
                <div className="text-sm font-semibold text-[#1a331d]">
                  {progress.bestScore16.toLocaleString()}
                </div>
              </div>
              <div className="shadow-shadcn-sm rounded-lg border border-white/60 bg-white/55 py-2 px-2">
                <div className="text-[10px] text-[#4b5d4d]">Large</div>
                <div className="text-sm font-semibold text-[#1a331d]">
                  {progress.bestScore20.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#3b4e3d] mb-2">Fruits Collected</span>
            <div className="space-y-1.5 text-xs">
              {FRUIT_TYPES.map((f) => (
                <div key={f.type} className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[#2d3e2f]">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: f.rare ? '#e11d48' : f.color }}
                    />
                    <span className={f.rare ? 'font-semibold text-[#be123c]' : ''}>{f.label}</span>
                  </span>
                  <span className="font-mono tabular-nums font-medium text-[#1c2b1e]">
                    {(fruitCounts[f.type] ?? 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#1c2b1e]/10 flex items-center gap-2">
            <button
              type="button"
              onClick={onSignOut}
              className="shadow-shadcn-sm flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-white/60 bg-white/55 hover:bg-white/80 text-[#1c2b1e] text-xs font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
            <button
              type="button"
              onClick={onDeleteProgress}
              title="Delete saved cloud progress"
              aria-label="Delete saved cloud progress"
              className="shadow-shadcn-sm inline-flex items-center justify-center h-9 px-3 rounded-lg border border-red-200/70 bg-red-50/75 hover:bg-red-100/90 text-red-700 text-xs font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
