import { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { BoardTheme, FruitType } from './types';

export interface PlayerProgress {
  ownerId: string;
  displayName: string;
  bestScore12: number;
  bestScore16: number;
  bestScore20: number;
  gamesPlayed: number;
  bananaCount: number;
  orangeCount: number;
  appleCount: number;
  pineappleCount: number;
  watermelonCount: number;
  preferredTheme: BoardTheme;
}

const COLLECTION = 'playerProgress';
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const MAX_SCORE = 1_000_000;
const MAX_GAMES = 100_000;
const MAX_DISPLAY_NAME = 60;

function clampInt(val: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(max, Math.floor(val)));
}

function sanitizeDisplayName(name: string | null | undefined): string {
  const cleaned = (name ?? '').trim().slice(0, MAX_DISPLAY_NAME);
  return cleaned.length > 0 ? cleaned : 'Player';
}

function sanitizeTheme(theme: unknown): BoardTheme {
  return theme === 'wood' ? 'wood' : 'grass';
}

function assertValidUid(uid: string): boolean {
  return uid.length >= 1 && uid.length <= 128 && ID_REGEX.test(uid);
}

function readLocalBest(size: '12x12' | '16x16' | '20x20'): number {
  try {
    const val = window.localStorage.getItem(`vipera_grid_best_${size}`);
    if (!val) return 0;
    const parsed = Number.parseInt(val, 10);
    return Number.isFinite(parsed) ? clampInt(parsed, MAX_SCORE) : 0;
  } catch {
    return 0;
  }
}

export function buildProgressFromDoc(uid: string, raw: Record<string, unknown>): PlayerProgress {
  return {
    ownerId: uid,
    displayName: sanitizeDisplayName(typeof raw.displayName === 'string' ? raw.displayName : 'Player'),
    bestScore12: clampInt(Number(raw.bestScore12), MAX_SCORE),
    bestScore16: clampInt(Number(raw.bestScore16), MAX_SCORE),
    bestScore20: clampInt(Number(raw.bestScore20), MAX_SCORE),
    gamesPlayed: clampInt(Number(raw.gamesPlayed), MAX_GAMES),
    bananaCount: clampInt(Number(raw.bananaCount), MAX_SCORE),
    orangeCount: clampInt(Number(raw.orangeCount), MAX_SCORE),
    appleCount: clampInt(Number(raw.appleCount), MAX_SCORE),
    pineappleCount: clampInt(Number(raw.pineappleCount), MAX_SCORE),
    watermelonCount: clampInt(Number(raw.watermelonCount), MAX_SCORE),
    preferredTheme: sanitizeTheme(raw.preferredTheme),
  };
}

/**
 * Loads the player's cloud progress on sign-in, creating it if absent and merging
 * any higher guest scores stored locally on this device.
 */
export async function loadOrCreatePlayerProgress(
  user: User,
  currentTheme: BoardTheme,
): Promise<PlayerProgress | null> {
  if (!user.uid || !assertValidUid(user.uid) || !user.emailVerified) return null;

  const ref = doc(db, COLLECTION, user.uid);
  const path = `${COLLECTION}/${user.uid}`;
  const localBest12 = readLocalBest('12x12');
  const localBest16 = readLocalBest('16x16');
  const localBest20 = readLocalBest('20x20');

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const displayName = sanitizeDisplayName(user.displayName);

  if (!snap.exists()) {
    const initial: PlayerProgress = {
      ownerId: user.uid,
      displayName,
      bestScore12: localBest12,
      bestScore16: localBest16,
      bestScore20: localBest20,
      gamesPlayed: 0,
      bananaCount: 0,
      orangeCount: 0,
      appleCount: 0,
      pineappleCount: 0,
      watermelonCount: 0,
      preferredTheme: sanitizeTheme(currentTheme),
    };
    try {
      await setDoc(ref, {
        ...initial,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return initial;
  }

  const existing = buildProgressFromDoc(user.uid, snap.data() as Record<string, unknown>);
  const mergedBest12 = Math.max(existing.bestScore12, localBest12);
  const mergedBest16 = Math.max(existing.bestScore16, localBest16);
  const mergedBest20 = Math.max(existing.bestScore20, localBest20);
  const needsMerge =
    mergedBest12 > existing.bestScore12 ||
    mergedBest16 > existing.bestScore16 ||
    mergedBest20 > existing.bestScore20 ||
    existing.displayName !== displayName;

  if (needsMerge) {
    const next: PlayerProgress = {
      ...existing,
      displayName,
      bestScore12: mergedBest12,
      bestScore16: mergedBest16,
      bestScore20: mergedBest20,
    };
    try {
      await updateDoc(ref, {
        displayName: next.displayName,
        bestScore12: next.bestScore12,
        bestScore16: next.bestScore16,
        bestScore20: next.bestScore20,
        gamesPlayed: next.gamesPlayed,
        bananaCount: next.bananaCount,
        orangeCount: next.orangeCount,
        appleCount: next.appleCount,
        pineappleCount: next.pineappleCount,
        watermelonCount: next.watermelonCount,
        preferredTheme: next.preferredTheme,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return next;
  }

  return existing;
}

export async function saveCompletedRunProgress(
  user: User,
  current: PlayerProgress,
  gridId: '12x12' | '16x16' | '20x20',
  runScore: number,
  runFruits: Record<FruitType, number>,
  theme: BoardTheme,
): Promise<PlayerProgress> {
  const safeScore = clampInt(runScore, MAX_SCORE);
  const next: PlayerProgress = {
    ...current,
    displayName: sanitizeDisplayName(user.displayName || current.displayName),
    bestScore12: gridId === '12x12' ? Math.max(current.bestScore12, safeScore) : current.bestScore12,
    bestScore16: gridId === '16x16' ? Math.max(current.bestScore16, safeScore) : current.bestScore16,
    bestScore20: gridId === '20x20' ? Math.max(current.bestScore20, safeScore) : current.bestScore20,
    gamesPlayed: clampInt(current.gamesPlayed + 1, MAX_GAMES),
    bananaCount: clampInt(current.bananaCount + (runFruits.banana || 0), MAX_SCORE),
    orangeCount: clampInt(current.orangeCount + (runFruits.orange || 0), MAX_SCORE),
    appleCount: clampInt(current.appleCount + (runFruits.apple || 0), MAX_SCORE),
    pineappleCount: clampInt(current.pineappleCount + (runFruits.pineapple || 0), MAX_SCORE),
    watermelonCount: clampInt(current.watermelonCount + (runFruits.watermelon || 0), MAX_SCORE),
    preferredTheme: sanitizeTheme(theme),
  };

  if (!assertValidUid(user.uid) || !user.emailVerified) return next;

  const ref = doc(db, COLLECTION, user.uid);
  const path = `${COLLECTION}/${user.uid}`;
  try {
    await updateDoc(ref, {
      displayName: next.displayName,
      bestScore12: next.bestScore12,
      bestScore16: next.bestScore16,
      bestScore20: next.bestScore20,
      gamesPlayed: next.gamesPlayed,
      bananaCount: next.bananaCount,
      orangeCount: next.orangeCount,
      appleCount: next.appleCount,
      pineappleCount: next.pineappleCount,
      watermelonCount: next.watermelonCount,
      preferredTheme: next.preferredTheme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return next;
}

export async function saveThemePreference(user: User, theme: BoardTheme): Promise<void> {
  if (!assertValidUid(user.uid) || !user.emailVerified) return;
  const ref = doc(db, COLLECTION, user.uid);
  const path = `${COLLECTION}/${user.uid}`;
  try {
    await updateDoc(ref, {
      preferredTheme: sanitizeTheme(theme),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedProgress(user: User): Promise<void> {
  if (!assertValidUid(user.uid) || !user.emailVerified) return;
  const ref = doc(db, COLLECTION, user.uid);
  const path = `${COLLECTION}/${user.uid}`;
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
