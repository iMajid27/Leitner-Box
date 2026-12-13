import type {
  AnswerResult,
  Flashcard,
  IntervalUnit,
  StudyAnswerRecord,
  StudyMode,
  StudySession,
} from '../types/models';
import {
  applyLeitnerReview,
  generateId,
  getDueCardsForDeck,
  getNextUpcomingReviewAt,
} from './leitner';

export type StartSessionResult =
  | { ok: true; session: StudySession }
  | { ok: false; error: string; nextReviewAt: number | null };

export interface SubmitAnswerInput {
  session: StudySession;
  cards: readonly Flashcard[];
  expectedCardId: string;
  result: AnswerResult;
  intervalUnit: IntervalUnit;
  timedOut: boolean;
  now?: number;
}

export type SubmitAnswerResult =
  | {
      ok: true;
      session: StudySession;
      cards: Flashcard[];
      record: StudyAnswerRecord;
      sessionEnded: boolean;
    }
  | { ok: false; error: string };

export interface UndoRedoStateResult {
  changed: boolean;
  session: StudySession;
  cards: Flashcard[];
  undoStack: StudyAnswerRecord[];
  redoStack: StudyAnswerRecord[];
}

/**
 * آغاز جلسه مطالعه فقط در صورت وجود کارت سررسیدشده برای مجموعه انتخابی
 */
export function startStudySession(
  deckId: string,
  cards: readonly Flashcard[],
  mode: StudyMode,
  now: number = Date.now()
): StartSessionResult {
  const dueCards = getDueCardsForDeck(cards, deckId, now);

  if (dueCards.length === 0) {
    const nextReviewAt = getNextUpcomingReviewAt(cards, deckId, now);
    return {
      ok: false,
      error: 'هیچ کارت سررسیدشده‌ای برای این مجموعه وجود ندارد.',
      nextReviewAt,
    };
  }

  const session: StudySession = {
    id: generateId(),
    deckId,
    mode,
    cardIds: dueCards.map((card) => card.id),
    currentIndex: 0,
    phase: 'question',
    records: [],
    startedAt: now,
    endedAt: null,
  };

  return { ok: true, session };
}

/**
 * نمایش پاسخ کارت فعلی (گذار معتبر فقط از حالت question به answer)
 */
export function revealSessionAnswer(session: StudySession): StudySession {
  if (session.phase !== 'question') {
    return session;
  }

  return {
    ...session,
    phase: 'answer',
  };
}

/**
 * ثبت پاسخ برای کارت فعلی همراه با جلوگیری قطعی از ثبت تکراری یا حالت ناممکن
 */
export function submitSessionAnswer(
  input: SubmitAnswerInput
): SubmitAnswerResult {
  const {
    session,
    cards,
    expectedCardId,
    result,
    intervalUnit,
    timedOut,
    now = Date.now(),
  } = input;

  if (session.phase === 'completed') {
    return { ok: false, error: 'این جلسه مطالعه به پایان رسیده است.' };
  }

  const activeCardId = session.cardIds[session.currentIndex];
  if (!activeCardId || activeCardId !== expectedCardId) {
    return { ok: false, error: 'این کارت قبلاً پاسخ داده شده یا فعال نیست.' };
  }

  // در پاسخ دستی، کاربر باید ابتدا پاسخ کارت را دیده باشد؛
  // اما در حالت پایان زمان (timedOut)، ثبت غلط حتی در مرحله سوال مجاز است.
  if (!timedOut && session.phase !== 'answer') {
    return { ok: false, error: 'ابتدا پاسخ کارت را مشاهده کنید.' };
  }

  const cardIndex = cards.findIndex((card) => card.id === activeCardId);
  if (cardIndex === -1) {
    return { ok: false, error: 'کارت مورد نظر یافت نشد.' };
  }

  const { updatedCard, record } = applyLeitnerReview(
    cards[cardIndex],
    result,
    intervalUnit,
    timedOut,
    now
  );

  const nextCards = cards.map((card, index) =>
    index === cardIndex ? updatedCard : card
  );

  const nextIndex = session.currentIndex + 1;
  const sessionEnded = nextIndex >= session.cardIds.length;

  const nextSession: StudySession = {
    ...session,
    currentIndex: nextIndex,
    phase: sessionEnded ? 'completed' : 'question',
    records: [...session.records, record],
    endedAt: sessionEnded ? now : null,
  };

  return {
    ok: true,
    session: nextSession,
    cards: nextCards,
    record,
    sessionEnded,
  };
}

/**
 * پایان زودهنگام جلسه بدون تغییر دادن کارت‌های پاسخ‌داده‌نشده
 */
export function finishSessionEarly(
  session: StudySession,
  now: number = Date.now()
): StudySession {
  if (session.phase === 'completed') {
    return session;
  }

  return {
    ...session,
    phase: 'completed',
    endedAt: now,
  };
}

/**
 * بازگرداندن آخرین پاسخ (Undo) — فقط در جلسه عادی و پیش از پایان جلسه
 */
export function undoSessionAnswer(
  session: StudySession,
  cards: readonly Flashcard[],
  undoStack: readonly StudyAnswerRecord[],
  redoStack: readonly StudyAnswerRecord[]
): UndoRedoStateResult {
  if (
    session.mode !== 'normal' ||
    session.phase === 'completed' ||
    undoStack.length === 0 ||
    session.records.length === 0 ||
    session.currentIndex <= 0
  ) {
    return {
      changed: false,
      session,
      cards: [...cards],
      undoStack: [...undoStack],
      redoStack: [...redoStack],
    };
  }

  const lastRecord = undoStack[undoStack.length - 1];
  const nextUndoStack = undoStack.slice(0, -1);
  const nextRedoStack = [...redoStack, lastRecord];

  const nextCards = cards.map((card) =>
    card.id === lastRecord.cardId
      ? {
          ...card,
          box: lastRecord.previousBox,
          nextReviewAt: lastRecord.previousNextReviewAt,
        }
      : card
  );

  const nextSession: StudySession = {
    ...session,
    currentIndex: session.currentIndex - 1,
    phase: 'answer',
    records: session.records.slice(0, -1),
  };

  return {
    changed: true,
    session: nextSession,
    cards: nextCards,
    undoStack: nextUndoStack,
    redoStack: nextRedoStack,
  };
}

/**
 * اعمال مجدد آخرین پاسخ بازگردانده‌شده (Redo) — فقط در جلسه عادی
 */
export function redoSessionAnswer(
  session: StudySession,
  cards: readonly Flashcard[],
  undoStack: readonly StudyAnswerRecord[],
  redoStack: readonly StudyAnswerRecord[],
  now: number = Date.now()
): UndoRedoStateResult {
  if (
    session.mode !== 'normal' ||
    session.phase === 'completed' ||
    redoStack.length === 0
  ) {
    return {
      changed: false,
      session,
      cards: [...cards],
      undoStack: [...undoStack],
      redoStack: [...redoStack],
    };
  }

  const recordToRedo = redoStack[redoStack.length - 1];
  const nextRedoStack = redoStack.slice(0, -1);
  const nextUndoStack = [...undoStack, recordToRedo];

  const nextCards = cards.map((card) =>
    card.id === recordToRedo.cardId
      ? {
          ...card,
          box: recordToRedo.newBox,
          nextReviewAt: recordToRedo.newNextReviewAt,
        }
      : card
  );

  const nextIndex = session.currentIndex + 1;
  const sessionEnded = nextIndex >= session.cardIds.length;

  const nextSession: StudySession = {
    ...session,
    currentIndex: nextIndex,
    phase: sessionEnded ? 'completed' : 'question',
    records: [...session.records, recordToRedo],
    endedAt: sessionEnded ? now : null,
  };

  return {
    changed: true,
    session: nextSession,
    cards: nextCards,
    undoStack: sessionEnded ? [] : nextUndoStack,
    redoStack: sessionEnded ? [] : nextRedoStack,
  };
}

/**
 * همگام‌سازی امن جلسه فعال در صورتی که یک یا چند کارت از آن حذف شوند
 */
export function reconcileSessionAfterCardDeletion(
  session: StudySession | null,
  deletedCardIds: ReadonlySet<string>,
  now: number = Date.now()
): { session: StudySession | null; touched: boolean } {
  if (!session || deletedCardIds.size === 0) {
    return { session, touched: false };
  }

  let touched = false;
  let removedBeforeCurrent = 0;
  const remainingCardIds: string[] = [];

  session.cardIds.forEach((cardId, index) => {
    if (deletedCardIds.has(cardId)) {
      touched = true;
      if (index < session.currentIndex) {
        removedBeforeCurrent += 1;
      }
    } else {
      remainingCardIds.push(cardId);
    }
  });

  if (!touched) {
    return { session, touched: false };
  }

  if (remainingCardIds.length === 0) {
    return { session: null, touched: true };
  }

  const adjustedIndex = Math.max(0, session.currentIndex - removedBeforeCurrent);

  if (session.phase !== 'completed' && adjustedIndex >= remainingCardIds.length) {
    return {
      session: {
        ...session,
        cardIds: remainingCardIds,
        currentIndex: remainingCardIds.length,
        phase: 'completed',
        endedAt: now,
      },
      touched: true,
    };
  }

  const currentCardWasDeleted =
    session.phase !== 'completed' &&
    deletedCardIds.has(session.cardIds[session.currentIndex]);

  return {
    session: {
      ...session,
      cardIds: remainingCardIds,
      currentIndex: adjustedIndex,
      phase: currentCardWasDeleted ? 'question' : session.phase,
    },
    touched: true,
  };
}