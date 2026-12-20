import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { Home, GraduationCap, Play, User as UserIcon, X } from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { AiCoachBanner } from './components/AiCoachBanner';
import { ControlDock } from './components/ControlDock';
import { LandingOverlay } from './components/LandingOverlay';
import { MobileControls } from './components/MobileControls';
import { TelemetryPanel } from './components/TelemetryPanel';
import { VisionCanvas, VisionCanvasHandle } from './components/VisionCanvas';
import { auth, googleProvider, testConnection } from './firebase';
import { runHamiltonianVerification } from './game/algorithms';
import { SynthAudio } from './game/audio';
import {
  deleteSavedProgress,
  loadOrCreatePlayerProgress,
  PlayerProgress,
  saveCompletedRunProgress,
  saveThemePreference,
} from './game/cloudProgress';
import { SnakeEngine } from './game/engine';
import type { SnakeScene3D } from './game/snakeScene';
import {
  BoardTheme,
  CameraPreset,
  Direction,
  FRUIT_TYPES,
  FruitPickupToast,
  getFruitMeta,
  GRID_CONFIGS,
  SolverMode,
  TelemetrySnapshot,
  turnRelative,
  VerificationResult,
  VisionLayer,
} from './game/types';

type Screen = 'landing' | 'playing';
type MobileView = 'game' | 'telemetry' | 'vision';

const THEME_STORAGE_KEY = 'vipera_grid_theme';

function loadSavedTheme(): BoardTheme {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    return val === 'wood' ? 'wood' : 'grass';
  } catch {
    return 'grass';
  }
}

function createInitialTelemetry(cols = 16, rows = 16): TelemetrySnapshot {
  return {
    status: 'running',
    mode: 'hybrid',
    cols,
    rows,
    score: 0,
    bestScore: 0,
    length: 4,
    totalCells: cols * rows,
    fillPercent: Math.round((4 / (cols * rows)) * 1000) / 10,
    streak: 0,
    speed: 10,
    ticks: 0,
    growthChargePercent: 0,
    fruitType: 'apple',
    fruitLabel: 'Apple',
    fruitColor: '#dc2626',
    fruitPoints: 25,
    fruitGrowthPercent: 150,
    fruitRare: false,
    eatenCounts: { banana: 0, orange: 0, apple: 0, pineapple: 0, watermelon: 0 },
    plannerState: 'Hamiltonian Cycle',
    plannerReason: 'Calibrating lawn and closed cycle',
    bfsLength: 0,
    tailPathLength: 0,
    tailSafe: true,
    reachableCount: cols * rows,
    solveTimeMs: 0,
    avgSolveTimeMs: 0,
    headSubCell: { x: 0, z: 0 },
    heading: 'RIGHT',
    hasBonusOrb: false,
    bonusFruitLabel: '',
    bonusTimeLeft: 0,
    lastEvent: 'none',
    calibration: {
      gridWidth: cols,
      gridHeight: rows,
      boardHexA: '#4f8f32',
      boardHexB: '#58993a',
      snakeHex: '#2f7d32',
      foodHex: '#dc2626',
    },
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnakeEngine | null>(null);
  const sceneRef = useRef<SnakeScene3D | null>(null);
  const audioRef = useRef<SynthAudio | null>(null);
  const visionRef = useRef<VisionCanvasHandle | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastUiSyncRef = useRef<number>(0);
  const cameraPresetRef = useRef<CameraPreset>('broadcast');
  const inspectorOpenRef = useRef<boolean>(false);
  const screenRef = useRef<Screen>('landing');
  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef<number>(0);
  const authUserRef = useRef<User | null>(null);
  const progressRef = useRef<PlayerProgress | null>(null);
  const gridIdRef = useRef<'12x12' | '16x16' | '20x20'>('16x16');
  const boardThemeRef = useRef<BoardTheme>('grass');
  const themeTouchedRef = useRef<boolean>(false);

  const [screen, setScreen] = useState<Screen>('landing');
  const [boardTheme, setBoardTheme] = useState<BoardTheme>(() => loadSavedTheme());
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(() => createInitialTelemetry(16, 16));
  const [pickupToast, setPickupToast] = useState<FruitPickupToast | null>(null);
  const [visionLayer, setVisionLayer] = useState<VisionLayer>('composite');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('broadcast');
  const [gridId, setGridId] = useState<'12x12' | '16x16' | '20x20'>('16x16');
  const [show3dPath, setShow3dPath] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(10);
  const [dockOpen, setDockOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [mobileView, setMobileView] = useState<MobileView>('game');
  const [helpOpen, setHelpOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [playerProgress, setPlayerProgress] = useState<PlayerProgress | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  cameraPresetRef.current = cameraPreset;
  inspectorOpenRef.current = inspectorOpen;
  screenRef.current = screen;
  authUserRef.current = authUser;
  progressRef.current = playerProgress;
  gridIdRef.current = gridId;
  boardThemeRef.current = boardTheme;

  const showToast = useCallback((toast: Omit<FruitPickupToast, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastSeqRef.current += 1;
    setPickupToast({ ...toast, id: toastSeqRef.current });
    toastTimerRef.current = window.setTimeout(() => {
      setPickupToast(null);
      toastTimerRef.current = null;
    }, 1500);
  }, []);

  const syncTelemetryNow = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setTelemetry(engine.getTelemetry());
    if (inspectorOpenRef.current) {
      visionRef.current?.draw();
    }
  }, []);

  useEffect(() => {
    const audio = new SynthAudio();
    audioRef.current = audio;

    const engine = new SnakeEngine(16, 16, (ev) => {
      if (ev.type === 'eat') {
        if (screenRef.current === 'playing') {
          audio.playEat(ev.streak ?? 1, ev.fruitType ?? 'apple');
          const meta = getFruitMeta(ev.fruitType ?? 'apple');
          showToast({
            label: meta.rare ? `Rare ${meta.label}` : meta.label,
            points: ev.pointsAwarded ?? meta.points,
            growthPercent: ev.growthPercent ?? meta.growthPercent,
            color: meta.rare ? '#e11d48' : meta.color,
            rare: meta.rare,
          });
        }
        sceneRef.current?.spawnBurst(ev.cell, 'eat', ev.fruitType);
      } else if (ev.type === 'bonus') {
        if (screenRef.current === 'playing') {
          audio.playBonus();
          showToast({
            label: 'Rare Watermelon',
            points: ev.pointsAwarded ?? 100,
            growthPercent: ev.growthPercent ?? 300,
            color: '#e11d48',
            rare: true,
          });
        }
        sceneRef.current?.spawnBurst(ev.cell, 'bonus', ev.fruitType);
      } else if (ev.type === 'crash') {
        if (screenRef.current === 'playing') audio.playCrash();
        sceneRef.current?.spawnBurst(ev.cell, 'crash');
        const activeUser = authUserRef.current;
        const activeProg = progressRef.current;
        const eng = engineRef.current;
        if (screenRef.current === 'playing' && eng && eng.mode === 'manual' && activeUser && activeProg) {
          const snap = eng.getTelemetry();
          saveCompletedRunProgress(
            activeUser,
            activeProg,
            gridIdRef.current,
            snap.score,
            snap.eatenCounts,
            boardThemeRef.current,
          )
            .then((updated) => setPlayerProgress(updated))
            .catch(() => {});
        }
      } else if (ev.type === 'win') {
        if (screenRef.current === 'playing') audio.playVictory();
        sceneRef.current?.spawnBurst(ev.cell, 'bonus', 'watermelon');
        const activeUser = authUserRef.current;
        const activeProg = progressRef.current;
        const eng = engineRef.current;
        if (screenRef.current === 'playing' && eng && eng.mode === 'manual' && activeUser && activeProg) {
          const snap = eng.getTelemetry();
          saveCompletedRunProgress(
            activeUser,
            activeProg,
            gridIdRef.current,
            snap.score,
            snap.eatenCounts,
            boardThemeRef.current,
          )
            .then((updated) => setPlayerProgress(updated))
            .catch(() => {});
        }
      }
      if (engineRef.current) {
        setTelemetry(engineRef.current.getTelemetry());
      }
    });
    engineRef.current = engine;
    setTelemetry(engine.getTelemetry());

    const mount = canvasMountRef.current;
    if (!mount) return;

    let scene: SnakeScene3D | null = null;
    let cancelled = false;
    const startScene = () => {
      void import('./game/snakeScene').then(({ SnakeScene3D: Scene }) => {
        if (cancelled || !mount.isConnected) return;
        scene = new Scene(mount, engine, {
          onFrameUpdate: () => {
            if (inspectorOpenRef.current) {
              visionRef.current?.draw();
            }
            const now = performance.now();
            if (now - lastUiSyncRef.current >= 90) {
              lastUiSyncRef.current = now;
              if (engineRef.current) {
                setTelemetry(engineRef.current.getTelemetry());
              }
            }
          },
          onContextLost: () => setContextLost(true),
          onContextRestored: () => setContextLost(false),
        });
        scene.setBoardTheme(boardThemeRef.current);
        scene.setCameraPreset(cameraPresetRef.current);
        scene.setLandingFraming(screenRef.current === 'landing');
        sceneRef.current = scene;
      }).catch((error: unknown) => {
        if (!cancelled) console.error('Unable to load the 3D game scene.', error);
      });
    };
    const sceneBootFrame = window.requestAnimationFrame(startScene);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(sceneBootFrame);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      scene?.dispose();
      sceneRef.current = null;
      engineRef.current = null;
    };
  }, [showToast]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setDiagnosticsEnabled(inspectorOpen);
    if (inspectorOpen) {
      visionRef.current?.draw();
    } else if (show3dPath) {
      setShow3dPath(false);
      sceneRef.current?.setShow3dPath(false);
    }
  }, [inspectorOpen, show3dPath]);

  useEffect(() => {
    sceneRef.current?.setLandingFraming(screen === 'landing');
  }, [screen]);

  // Validate Firestore connectivity and subscribe to Auth state cleanly
  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthError(null);
      if (user) {
        try {
          const prog = await loadOrCreatePlayerProgress(user, boardThemeRef.current);
          if (prog) {
            if (themeTouchedRef.current) {
              const chosenTheme = boardThemeRef.current;
              setPlayerProgress({ ...prog, preferredTheme: chosenTheme });
              if (prog.preferredTheme !== chosenTheme) {
                saveThemePreference(user, chosenTheme).catch(() => {});
              }
            } else {
              setPlayerProgress(prog);
              setBoardTheme(prog.preferredTheme);
              sceneRef.current?.setBoardTheme(prog.preferredTheme);
            }
            const eng = engineRef.current;
            if (eng) {
              const bestForSize =
                gridIdRef.current === '12x12'
                  ? prog.bestScore12
                  : gridIdRef.current === '20x20'
                    ? prog.bestScore20
                    : prog.bestScore16;
              eng.syncExternalBestScore(bestForSize);
              setTelemetry(eng.getTelemetry());
            }
          }
        } catch {
          setAuthError('Could not load saved cloud progress right now.');
        }
      } else {
        setPlayerProgress(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const handleSignIn = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        setAuthError(null);
      } else {
        setAuthError('Sign-in was blocked or unavailable. You can still play as Guest.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAccountOpen(false);
    setAuthError(null);
    try {
      await signOut(auth);
      setPlayerProgress(null);
    } catch {
      setAuthError('Could not sign out right now.');
    }
  }, []);

  const handleDeleteProgress = useCallback(async () => {
    if (!authUserRef.current) return;
    try {
      await deleteSavedProgress(authUserRef.current);
      setAccountOpen(false);
      await signOut(auth);
      setPlayerProgress(null);
    } catch {
      setAuthError('Could not delete saved progress right now.');
    }
  }, []);

  const handleBoardThemeChange = useCallback((theme: BoardTheme) => {
    themeTouchedRef.current = true;
    setBoardTheme(theme);
    sceneRef.current?.setBoardTheme(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
    if (authUserRef.current && progressRef.current) {
      saveThemePreference(authUserRef.current, theme).catch(() => {});
      setPlayerProgress((prev) => (prev ? { ...prev, preferredTheme: theme } : null));
    }
    if (inspectorOpenRef.current) {
      visionRef.current?.draw();
    }
  }, []);

  const handleStartGame = useCallback(() => {
    audioRef.current?.unlock();
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSpeed(speed);
    engine.reset('manual');
    setPickupToast(null);
    setInspectorOpen(false);
    setMobileView('game');
    setDockOpen(false);
    setScreen('playing');
    audioRef.current?.playModeSwitch();
    syncTelemetryNow();
  }, [speed, syncTelemetryNow]);

  const handleLearnWithAi = useCallback(() => {
    audioRef.current?.unlock();
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSpeed(speed);
    engine.reset('hybrid');
    setPickupToast(null);
    setHelpOpen(false);
    setInspectorOpen(false);
    setMobileView('game');
    setDockOpen(false);
    setScreen('playing');
    audioRef.current?.playModeSwitch();
    syncTelemetryNow();
  }, [speed, syncTelemetryNow]);

  const handleToggleAiCoach = useCallback(() => {
    audioRef.current?.unlock();
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.mode === 'manual') {
      engine.setMode('hybrid');
      setPickupToast(null);
    } else {
      engine.reset('manual');
      setInspectorOpen(false);
      setMobileView('game');
      setPickupToast(null);
    }
    audioRef.current?.playModeSwitch();
    syncTelemetryNow();
  }, [syncTelemetryNow]);

  const handleReturnToMenu = useCallback(() => {
    const engine = engineRef.current;
    if (engine) {
      engine.reset('hybrid');
    }
    setPickupToast(null);
    setInspectorOpen(false);
    setHelpOpen(false);
    setAccountOpen(false);
    setMobileView('game');
    setShow3dPath(false);
    sceneRef.current?.setShow3dPath(false);
    setCameraPreset('broadcast');
    sceneRef.current?.setCameraPreset('broadcast');
    setScreen('landing');
    syncTelemetryNow();
  }, [syncTelemetryNow]);

  const handleModeChange = useCallback(
    (mode: SolverMode) => {
      audioRef.current?.unlock();
      audioRef.current?.playModeSwitch();
      engineRef.current?.setMode(mode);
      syncTelemetryNow();
    },
    [syncTelemetryNow],
  );

  const handleTogglePause = useCallback(() => {
    audioRef.current?.unlock();
    engineRef.current?.togglePause();
    syncTelemetryNow();
  }, [syncTelemetryNow]);

  const handleRestart = useCallback(
    (modeOverride?: SolverMode) => {
      audioRef.current?.unlock();
      const engine = engineRef.current;
      if (!engine) return;
      setPickupToast(null);
      engine.reset(modeOverride ?? engine.mode);
      audioRef.current?.playModeSwitch();
      syncTelemetryNow();
    },
    [syncTelemetryNow],
  );

  const handleSpeedChange = useCallback(
    (val: number) => {
      setSpeed(val);
      engineRef.current?.setSpeed(val);
      syncTelemetryNow();
    },
    [syncTelemetryNow],
  );

  const handleCameraChange = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  }, []);

  const handleGridChange = useCallback(
    (nextId: '12x12' | '16x16' | '20x20') => {
      const cfg = GRID_CONFIGS.find((g) => g.id === nextId);
      if (!cfg || !engineRef.current) return;
      audioRef.current?.unlock();
      setGridId(nextId);
      engineRef.current.setGridSize(cfg.cols, cfg.rows);
      const prog = progressRef.current;
      if (prog) {
        const cloudBest =
          nextId === '12x12'
            ? prog.bestScore12
            : nextId === '20x20'
              ? prog.bestScore20
              : prog.bestScore16;
        engineRef.current.syncExternalBestScore(cloudBest);
      }
      sceneRef.current?.rebuildArena(cfg.cols, cfg.rows);
      setVerification(null);
      syncTelemetryNow();
    },
    [syncTelemetryNow],
  );

  const handleToggle3dPath = useCallback(() => {
    setShow3dPath((prev) => {
      const next = !prev;
      sceneRef.current?.setShow3dPath(next);
      return next;
    });
  }, []);

  const handleToggleInspector = useCallback(() => {
    setInspectorOpen((prev) => {
      const next = !prev;
      if (!next) setMobileView('game');
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleRunVerification = useCallback((runs: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    setVerifying(true);
    window.setTimeout(() => {
      const res = runHamiltonianVerification(engine.cols, engine.rows, runs);
      setVerification(res);
      setVerifying(false);
    }, 16);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const engine = engineRef.current;
      if (!engine) return;

      const key = e.key.toLowerCase();

      if (key === 'escape') {
        setHelpOpen(false);
        setAccountOpen(false);
        return;
      }
      if (screenRef.current === 'landing') {
        if (key === 'enter' || key === ' ') {
          e.preventDefault();
          handleStartGame();
        }
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setHelpOpen((o) => !o);
        return;
      }
      if (helpOpen) return;

      audioRef.current?.unlock();

      let dir: Direction | null = null;
      if (cameraPresetRef.current === 'chase') {
        if (key === 'arrowleft' || key === 'a') {
          dir = turnRelative(engine.steeringHeading, 'left');
        } else if (key === 'arrowright' || key === 'd') {
          dir = turnRelative(engine.steeringHeading, 'right');
        }
      } else {
        if (key === 'arrowup' || key === 'w') dir = 'UP';
        else if (key === 'arrowdown' || key === 's') dir = 'DOWN';
        else if (key === 'arrowleft' || key === 'a') dir = 'LEFT';
        else if (key === 'arrowright' || key === 'd') dir = 'RIGHT';
      }

      if (dir) {
        e.preventDefault();
        engine.queueDirection(dir);
        audioRef.current?.playTurn();
        syncTelemetryNow();
        return;
      }

      if (key === ' ') {
        e.preventDefault();
        handleTogglePause();
      } else if (key === 'r') {
        handleRestart();
      } else if (key === 'h') {
        setDockOpen((o) => !o);
      } else if (key === 'm') {
        handleToggleMute();
      } else if (key === '1') {
        handleCameraChange('broadcast');
      } else if (key === '2') {
        handleCameraChange('chase');
      } else if (key === '3') {
        handleCameraChange('top');
      } else if (key === '4') {
        handleCameraChange('orbit');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleCameraChange,
    handleRestart,
    handleStartGame,
    handleToggleMute,
    handleTogglePause,
    helpOpen,
    syncTelemetryNow,
  ]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartRef.current = null;
    if (e.target instanceof Element && e.target.closest('button, a, input, [role="toolbar"]')) {
      return;
    }
    if (screenRef.current !== 'playing' || cameraPresetRef.current === 'orbit') return;
    if (e.touches.length === 1) {
      touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const engine = engineRef.current;
    if (
      screenRef.current !== 'playing' ||
      engine?.mode !== 'manual' ||
      engine.status !== 'running'
    ) return;
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.hypot(dx, dy) < 28) return;

    audioRef.current?.unlock();
    if (cameraPresetRef.current === 'chase') {
      if (absX < 32 || absX < absY * 1.2) return;
      engine.queueDirection(turnRelative(engine.steeringHeading, dx > 0 ? 'right' : 'left'));
    } else if (absX > absY) {
      engine.queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      engine.queueDirection(dy > 0 ? 'DOWN' : 'UP');
    }
    audioRef.current?.playTurn();
    syncTelemetryNow();
  };

  const handleMobileDirection = (direction: Direction) => {
    const engine = engineRef.current;
    if (!engine || engine.mode !== 'manual' || engine.status !== 'running') return;

    if (cameraPresetRef.current === 'chase') {
      if (direction !== 'LEFT' && direction !== 'RIGHT') return;
      engine.queueDirection(turnRelative(engine.steeringHeading, direction === 'LEFT' ? 'left' : 'right'));
    } else {
      engine.queueDirection(direction);
    }

    audioRef.current?.unlock();
    audioRef.current?.playTurn();
    syncTelemetryNow();
  };

  const isManual = telemetry.mode === 'manual';
  const showPanels = screen === 'playing' && inspectorOpen;

  return (
    <div className="app-shell flex flex-col h-screen h-[100dvh] w-full overflow-hidden bg-[#eef3ea] text-[#1c2b1e]">
      {/* Floating warm smoked-glass HUD badges keep the Tuscan terrace full-bleed while playing */}

      {/* Mobile View Switcher (only shown when optional AI Inspector is open) */}
      {showPanels ? (
        <nav
          aria-label="Inspector view"
          className="mobile-inspector-nav lg:hidden shrink-0 grid grid-cols-3 bg-[#f8faf6] border-b border-[#d5dfd0]"
        >
          {(
            [
              { id: 'telemetry', label: 'Telemetry' },
              { id: 'game', label: 'Game' },
              { id: 'vision', label: 'AI Vision' },
            ] as const
          ).map((tab) => {
            const active = mobileView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMobileView(tab.id)}
                className={`h-11 text-xs font-medium transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#2f7d32] text-[#1c2b1e] bg-[#eef3ea]'
                    : 'border-transparent text-[#5a6c5c] hover:text-[#1c2b1e]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      ) : null}

      {/* Main Viewport & Optional Side Inspector Panels */}
      <div className="flex-1 min-h-0 flex flex-row relative overflow-hidden">
        {showPanels ? (
          <div
            className={`${
              mobileView === 'telemetry'
                ? 'block telemetry-panel-width'
                : 'hidden lg:block telemetry-panel-width'
            } shrink-0 h-full`}
          >
            <TelemetryPanel
              telemetry={telemetry}
              verification={verification}
              verifying={verifying}
              onModeChange={handleModeChange}
              onRunVerification={handleRunVerification}
            />
          </div>
        ) : null}

        <main
          className={`relative flex-1 min-w-0 h-full bg-[#dfd3be] overflow-hidden ${
            !showPanels || mobileView === 'game' ? 'block' : 'hidden lg:block'
          }`}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => {
            touchStartRef.current = null;
          }}
        >
          <div
            ref={canvasMountRef}
            className={screen === 'playing' ? 'game-stage w-full h-full' : 'w-full h-full'}
            data-testid="game-stage"
          />

          {/* Clean Landing Page Screen floating over the live sunlit 3D board */}
          {screen === 'landing' ? (
            <LandingOverlay
              gridId={gridId}
              speed={speed}
              boardTheme={boardTheme}
              bestScore={telemetry.bestScore}
              authReady={authReady}
              signingIn={signingIn}
              authError={authError}
              progress={playerProgress}
              onGridChange={handleGridChange}
              onSpeedChange={handleSpeedChange}
              onBoardThemeChange={handleBoardThemeChange}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onOpenAccount={() => setAccountOpen(true)}
              onStartGame={handleStartGame}
              onLearnWithAi={handleLearnWithAi}
            />
          ) : null}

          {/* Translucent warm smoked-glass corner HUD badge matching the Tuscan terrace */}
          {screen === 'playing' ? (
            <>
              <div className="pointer-events-none liquid-glass-dark mobile-safe-top absolute left-3 z-20 rounded-xl px-3.5 py-2.5 text-[#f7f2e4] score-hud-min-width">
                <div className="flex items-baseline justify-between gap-3 text-xs tracking-wide">
                  <span className="font-semibold text-[#e6dfc9]">SCORE:</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-[#fdf9ee]">
                    {telemetry.score.toLocaleString()}
                  </span>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-3 text-xs tracking-wide">
                  <span className="font-semibold text-[#e6dfc9]">SPEED:</span>
                  <span className="font-mono tabular-nums font-bold text-[#fdf9ee]">
                    {(speed / 10).toFixed(1).replace(/\.0$/, '')}x
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase shadow-xs ${
                      boardTheme === 'wood'
                        ? 'bg-[#6c4125]/85 text-[#f6e4c8]'
                        : 'bg-[#4f7d2c]/85 text-[#eef8e0]'
                    }`}
                  >
                    {boardTheme === 'wood' ? "Carpenter's Board" : 'Grass Lands'}
                  </span>
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full shrink-0 border border-white/50 shadow-xs"
                    style={{ backgroundColor: telemetry.fruitRare ? '#e11d48' : telemetry.fruitColor }}
                    title={telemetry.fruitLabel}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="mobile-safe-top absolute right-3 z-20 flex items-center gap-1.5">
                {playerProgress ? (
                  <button
                    type="button"
                    onClick={() => setAccountOpen(true)}
                    title="Saved scores & fruits"
                    className="liquid-glass-dark inline-flex h-9 items-center gap-1.5 px-3 rounded-lg hover:brightness-110 text-xs font-medium text-[#f7f2e4] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f7f2e4]"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-[#d8efb9]" aria-hidden="true" />
                    <span className="hidden sm:inline player-name-max-width truncate">{playerProgress.displayName}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!authReady || signingIn}
                    onClick={handleSignIn}
                    className="liquid-glass-dark h-9 px-3 rounded-lg hover:brightness-110 text-xs font-medium text-[#f7f2e4] transition-all whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f7f2e4]"
                  >
                    Sign in
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReturnToMenu}
                  title="Back to main menu"
                  aria-label="Back to main menu"
                  className="liquid-glass-dark inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:brightness-110 text-[#f7f2e4] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f7f2e4]"
                >
                  <Home className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : null}

          {/* Friendly AI Coach live tips bar when watching AI play */}
          {screen === 'playing' && !isManual ? (
            <AiCoachBanner
              telemetry={telemetry}
              inspectorOpen={inspectorOpen}
              onTakeControl={handleStartGame}
              onToggleMap={handleToggleInspector}
            />
          ) : null}

          {/* Smooth floating pickup feedback during player runs */}
          {screen === 'playing' && isManual && pickupToast ? (
            <div
              key={pickupToast.id}
              className="pointer-events-none liquid-glass-pill mobile-safe-top absolute left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs transition-opacity duration-300"
            >
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: pickupToast.color }}
                aria-hidden="true"
              />
              <span className={pickupToast.rare ? 'font-semibold text-[#be123c]' : 'font-medium text-[#1a331d]'}>
                {pickupToast.label}
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#2f7d32]">
                +{pickupToast.points}
              </span>
            </div>
          ) : null}

          {/* Close cam subtle steering hint */}
          {screen === 'playing' && isManual && !pickupToast && cameraPreset === 'chase' ? (
            <div className="pointer-events-none liquid-glass-pill mobile-safe-top absolute left-1/2 -translate-x-1/2 z-20 rounded-lg px-3 py-1 text-[11px] font-medium text-[#2f7d32]">
              A / D or swipe left/right to turn
            </div>
          ) : null}

          {screen === 'playing' && isManual && telemetry.ticks === 0 ? (
            <div className="pointer-events-none liquid-glass-pill mobile-safe-top-offset absolute left-1/2 -translate-x-1/2 z-20 w-[min(90%,320px)] rounded-lg px-3 py-1.5 text-center text-[11px] font-medium text-[#2f7d32]">
              {cameraPreset === 'chase'
                ? 'Tap a turn arrow, press A/D, or swipe to start'
                : 'Tap an arrow, use arrow keys/WASD, or swipe to start'}
            </div>
          ) : null}

          {/* Subtle rare Watermelon bonus countdown when active during player runs */}
          {screen === 'playing' && isManual && telemetry.hasBonusOrb ? (
            <div className="pointer-events-none liquid-glass-rose mobile-safe-top-offset absolute right-3 z-20 rounded-lg px-3 py-1.5 text-[11px] font-medium text-rose-800">
              Rare Watermelon · {telemetry.bonusTimeLeft.toFixed(1)}s
            </div>
          ) : null}

          {/* WebGL Context Lost fallback */}
          {contextLost ? (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#eef3ea]/95 p-6 text-center">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#1c2b1e]">
                  3D view paused
                </h2>
                <p className="mt-2 text-sm text-[#4b5d4d] max-w-sm">
                  The graphics context was interrupted. Waiting for automatic recovery, or reload to continue.
                </p>
              </div>
            </div>
          ) : null}

          {/* Game Over / Victory Card */}
          {screen === 'playing' && (telemetry.status === 'gameover' || telemetry.status === 'victory') ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none bg-[#182216]/20 backdrop-blur-[3px] px-4">
              <div className="pointer-events-auto liquid-glass w-full max-w-xs rounded-2xl p-6 text-center">
                <h2
                  className={`font-display text-2xl font-bold tracking-tight ${
                    telemetry.status === 'victory' ? 'text-[#256b29]' : 'text-[#1a331d]'
                  }`}
                >
                  {telemetry.status === 'victory' ? 'Board Cleared!' : 'Game Over'}
                </h2>
                <p className="mt-1.5 text-xs text-[#3b4e3d]">
                  {telemetry.status === 'victory'
                    ? 'You collected every fruit on the board.'
                    : `Collected ${
                        telemetry.eatenCounts.banana +
                        telemetry.eatenCounts.orange +
                        telemetry.eatenCounts.apple +
                        telemetry.eatenCounts.pineapple +
                        telemetry.eatenCounts.watermelon
                      } fruits.`}
                </p>

                <div className="shadow-shadcn-sm mt-4 flex items-baseline justify-center gap-6 rounded-xl border border-white/60 bg-white/45 py-3 font-mono tabular-nums text-sm">
                  <div>
                    <div className="text-[11px] text-[#4b5d4d]">Score</div>
                    <div className="text-[#1c2b1e] font-semibold text-base">
                      {telemetry.score.toLocaleString()}
                    </div>
                  </div>
                  <div className="h-7 w-px bg-[#1c2b1e]/10" aria-hidden="true" />
                  <div>
                    <div className="text-[11px] text-[#4b5d4d]">Best</div>
                    <div className="text-[#2f7d32] font-semibold text-base">
                      {telemetry.bestScore.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => handleRestart(telemetry.mode)}
                    className="shadow-shadcn-btn w-full py-2.5 px-4 rounded-xl bg-[#2f7d32] hover:bg-[#266929] text-white text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c2b1e]"
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={handleReturnToMenu}
                    className="shadow-shadcn-sm w-full py-2 px-4 rounded-xl border border-white/60 bg-white/55 hover:bg-white/80 text-[#1c2b1e] text-xs font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
                  >
                    Main Menu
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {screen === 'playing' &&
          isManual &&
          telemetry.status === 'running' &&
          !dockOpen ? (
            <MobileControls
              cameraPreset={cameraPreset}
              onDirection={handleMobileDirection}
            />
          ) : null}

          {screen === 'playing' ? (
            <ControlDock
              status={telemetry.status}
              cameraPreset={cameraPreset}
              boardTheme={boardTheme}
              speed={speed}
              gridId={gridId}
              isAiPlaying={!isManual}
              muted={muted}
              dockOpen={dockOpen}
              onTogglePause={handleTogglePause}
              onRestart={() => handleRestart()}
              onCameraChange={handleCameraChange}
              onBoardThemeChange={handleBoardThemeChange}
              onSpeedChange={handleSpeedChange}
              onGridChange={handleGridChange}
              onToggleAiCoach={handleToggleAiCoach}
              onToggleMute={handleToggleMute}
              onToggleDock={() => setDockOpen((o) => !o)}
              onOpenHelp={() => setHelpOpen(true)}
            />
          ) : null}
        </main>

        {showPanels ? (
          <div
            className={`${
              mobileView === 'vision'
                ? 'block vision-panel-width'
                : 'hidden lg:block vision-panel-width'
            } shrink-0 h-full`}
          >
            <VisionCanvas
              ref={visionRef}
              engineRef={engineRef}
              layer={visionLayer}
              boardTheme={boardTheme}
              onLayerChange={setVisionLayer}
              telemetry={telemetry}
            />
          </div>
        ) : null}
      </div>

      {/* Friendly How to Play Dialog with Watch AI Show Me CTA */}
      {helpOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="guide-dialog-title"
          className="mobile-viewport-dialog fixed inset-0 z-50 flex justify-center bg-[#182216]/32 backdrop-blur-[6px]"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="mobile-viewport-dialog-card liquid-glass w-full max-w-sm rounded-2xl p-6 text-[#1c2b1e]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#1c2b1e]/10">
              <h2 id="guide-dialog-title" className="font-display text-lg font-bold text-[#162418]">
                How to Play Python
              </h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Close guide"
                className="inline-flex items-center justify-center h-8 w-8 rounded-md text-[#3b4e3d] hover:text-[#1c2b1e] hover:bg-white/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f7d32]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs leading-relaxed">
              <p className="text-[#2d3e2f]">
                Move your green snake to eat fruit and rack up points. Don&apos;t bump into the board edge or your own tail!
              </p>

              <div className="shadow-shadcn-sm space-y-1.5 rounded-xl border border-white/55 bg-white/45 p-3 text-[#2d3e2f]">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#1a331d]">Move</span>
                  <span className="font-mono text-[#2f7d32]">Arrow Keys · WASD · Swipe</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-[#1a331d]">Pause / Play</span>
                  <span className="font-mono text-[#2f7d32]">Space</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-[#1a331d]">Restart</span>
                  <span className="font-mono text-[#2f7d32]">R</span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#1c2b1e]/10">
                <h3 className="font-semibold text-[#1a331d] mb-2">Fruit Points</h3>
                <ul className="space-y-1 text-[#2d3e2f]">
                  {FRUIT_TYPES.map((f) => (
                    <li key={f.type} className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: f.rare ? '#e11d48' : f.color }}
                        />
                        <span className={f.rare ? 'font-semibold text-[#be123c]' : 'font-medium text-[#1c2b1e]'}>
                          {f.label}
                          {f.rare ? ' (Rare!)' : ''}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[#3b4e3d]">
                        +{f.points} pts
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleLearnWithAi}
                  className="shadow-shadcn-sm inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/65 bg-white/60 hover:bg-white/80 text-[#1a521d] text-xs font-semibold transition-all cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4 text-[#2f7d32]" aria-hidden="true" />
                  <span>Watch AI Show Me</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  className="shadow-shadcn-btn inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#2f7d32] hover:bg-[#266929] text-white text-xs font-semibold transition-all cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Got It, Let&apos;s Play</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {/* Saved Account Progress Modal */}
      {accountOpen && playerProgress ? (
        <AccountModal
          progress={playerProgress}
          onClose={() => setAccountOpen(false)}
          onSignOut={handleSignOut}
          onDeleteProgress={handleDeleteProgress}
        />
      ) : null}
    </div>
  );
}
