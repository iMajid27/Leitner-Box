import { createContext, useContext } from 'react';
import type {
  AnswerResult,
  AppSettings,
  Deck,
  Flashcard,
  StudyMode,
  StudySession,
} from '../types/models';

export type ActionResult = { ok: true } | { ok: false; error: string };

export type StartSessionActionResult =
  | { ok: true }
  | { ok: false; error: string; nextReviewAt?: number | null };

export type ImportJsonActionResult =
  | { ok: true; decksCount: number; cardsCount: number }
  | { ok: false; error: string };

export interface AppContextValue {
  decks: readonly Deck[];
  cards: readonly Flashcard[];
  activeSession: StudySession | null;
  settings: AppSettings;
  storageWarnings: readonly string[];
  storageError: string | null;
  canUndo: boolean;
  canRedo: boolean;

  // عملیات مجموعه‌ها
  addDeck: (name: string) => ActionResult;
  renameDeck: (deckId: string, newName: string) => ActionResult;
  deleteDeck: (deckId: string) => void;

  // عملیات فلش‌کارت‌های عادی
  addBasicCard: (
    deckId: string,
    question: string,
    answer: string
  ) => ActionResult;
  updateBasicCard: (
    cardId: string,
    question: string,
    answer: string
  ) => ActionResult;
  deleteCard: (cardId: string) => void;

  // عملیات کارت‌های جای خالی (Cloze)
  addClozeCards: (deckId: string, template: string) => ActionResult;
  updateClozeGroup: (
    deckId: string,
    groupId: string,
    template: string
  ) => ActionResult;
  deleteClozeGroup: (groupId: string) => void;

  // عملیات جلسه مطالعه و Undo/Redo
  startSession: (deckId: string, mode?: StudyMode) => StartSessionActionResult;
  revealAnswer: () => void;
  answerCurrentCard: (
    expectedCardId: string,
    result: AnswerResult,
    timedOut?: boolean
  ) => ActionResult;
  finishSessionEarly: () => void;
  clearSession: () => void;
  undoLastAnswer: () => void;
  redoLastAnswer: () => void;

  // تنظیمات و ورود/خروج JSON
  updateSettings: (partial: Partial<AppSettings>) => void;
  importJsonText: (rawText: string) => ImportJsonActionResult;
  exportJson: () => void;
  dismissWarnings: () => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside an AppProvider.');
  }
  return ctx;
}