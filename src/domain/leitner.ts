import type {
  AnswerResult,
  Deck,
  Flashcard,
  IntervalUnit,
  LeitnerBox,
  StudyAnswerRecord,
} from '../types/models';

export const MS_PER_MINUTE = 60 * 1000;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * فاصله مرور برای هر جعبه (بر حسب روز در حالت عادی، یا دقیقه در حالت آزمایشی)
 */
export const LEITNER_INTERVALS: Readonly<Record<LeitnerBox, number>> = {
  1: 1,
  2: 2,
  3: 4,
  4: 8,
  5: 16,
};

/**
 * جدول انتقال جعبه در صورت پاسخ درست (جعبه ۵ در همان ۵ می‌ماند)
 */
const NEXT_BOX_ON_CORRECT: Readonly<Record<LeitnerBox, LeitnerBox>> = {
  1: 2,
  2: 3,
  3: 4,
  4: 5,
  5: 5,
};

/**
 * ساخت شناسه یکتا بدون نیاز به کتابخانه خارجی
 */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * محاسبه شماره جعبه جدید بر اساس جعبه فعلی و نتیجه پاسخ
 */
export function getNextBox(
  currentBox: LeitnerBox,
  result: AnswerResult
): LeitnerBox {
  if (result === 'wrong') {
    return 1;
  }
  return NEXT_BOX_ON_CORRECT[currentBox];
}

/**
 * محاسبه زمان مرور بعدی (Timestamp) بر اساس «جعبه جدید» و واحد زمانی تنظیمات
 */
export function calculateNextReviewAt(
  newBox: LeitnerBox,
  intervalUnit: IntervalUnit,
  now: number = Date.now()
): number {
  const amount = LEITNER_INTERVALS[newBox];
  const unitMs = intervalUnit === 'minute' ? MS_PER_MINUTE : MS_PER_DAY;
  return now + amount * unitMs;
}

/**
 * اعمال نتیجه مرور روی یک کارت (به‌صورت Immutable — بدون تغییر شیء اصلی)
 */
export function applyLeitnerReview(
  card: Flashcard,
  result: AnswerResult,
  intervalUnit: IntervalUnit,
  timedOut: boolean = false,
  now: number = Date.now()
): { updatedCard: Flashcard; record: StudyAnswerRecord } {
  const newBox = getNextBox(card.box, result);
  const newNextReviewAt = calculateNextReviewAt(newBox, intervalUnit, now);

  const updatedCard: Flashcard = {
    ...card,
    box: newBox,
    nextReviewAt: newNextReviewAt,
  };

  const record: StudyAnswerRecord = {
    cardId: card.id,
    result,
    timedOut,
    previousBox: card.box,
    previousNextReviewAt: card.nextReviewAt,
    newBox,
    newNextReviewAt,
    answeredAt: now,
  };

  return { updatedCard, record };
}

/**
 * بررسی سررسید شدن کارت (زمان مرور رسیده یا گذشته است)
 */
export function isCardDue(card: Flashcard, now: number = Date.now()): boolean {
  return card.nextReviewAt <= now;
}

/**
 * استخراج کارت‌های سررسیدشده یک مجموعه به ترتیب قدیمی‌ترین زمان مرور
 */
export function getDueCardsForDeck(
  cards: readonly Flashcard[],
  deckId: string,
  now: number = Date.now()
): Flashcard[] {
  return cards
    .filter((card) => card.deckId === deckId && isCardDue(card, now))
    .sort((a, b) => {
      if (a.nextReviewAt !== b.nextReviewAt) {
        return a.nextReviewAt - b.nextReviewAt;
      }
      return a.createdAt - b.createdAt;
    });
}

/**
 * پیدا کردن نزدیک‌ترین زمان مرور بعدی برای زمانی که هیچ کارت سررسیدشده‌ای وجود ندارد
 */
export function getNextUpcomingReviewAt(
  cards: readonly Flashcard[],
  deckId: string,
  now: number = Date.now()
): number | null {
  let earliest: number | null = null;

  for (const card of cards) {
    if (card.deckId !== deckId || card.nextReviewAt <= now) {
      continue;
    }
    if (earliest === null || card.nextReviewAt < earliest) {
      earliest = card.nextReviewAt;
    }
  }

  return earliest;
}

/**
 * آمار خلاصه یک مجموعه برای نمایش در صفحه مجموعه‌ها
 */
export interface DeckStats {
  totalCards: number;
  dueCards: number;
  nextReviewAt: number | null;
}

export function getDeckStats(
  cards: readonly Flashcard[],
  deckId: string,
  now: number = Date.now()
): DeckStats {
  let totalCards = 0;
  let dueCards = 0;
  let nextReviewAt: number | null = null;

  for (const card of cards) {
    if (card.deckId !== deckId) {
      continue;
    }
    totalCards += 1;
    if (isCardDue(card, now)) {
      dueCards += 1;
    } else if (nextReviewAt === null || card.nextReviewAt < nextReviewAt) {
      nextReviewAt = card.nextReviewAt;
    }
  }

  return { totalCards, dueCards, nextReviewAt };
}

/**
 * ساخت مجموعه جدید
 */
export function createDeck(name: string, now: number = Date.now()): Deck {
  return {
    id: generateId(),
    name: name.trim(),
    createdAt: now,
  };
}

/**
 * ساخت فلش‌کارت عادی جدید (در جعبه ۱ و از همان ابتدا قابل مرور)
 */
export function createBasicCard(
  deckId: string,
  question: string,
  answer: string,
  now: number = Date.now()
): Flashcard {
  return {
    id: generateId(),
    deckId,
    question: question.trim(),
    answer: answer.trim(),
    box: 1,
    nextReviewAt: now,
    createdAt: now,
  };
}

/**
 * محاسبه آمار پایانی جلسه مطالعه از روی رکوردهای ثبت‌شده
 */
export interface StudySummary {
  totalAnswered: number;
  correctCount: number;
  wrongCount: number;
  successRate: number;
  boxChangedCount: number;
  timedOutCount: number;
  durationMs: number;
}

export function calculateStudySummary(
  records: readonly StudyAnswerRecord[],
  startedAt: number,
  endedAt: number | null,
  now: number = Date.now()
): StudySummary {
  let correctCount = 0;
  let wrongCount = 0;
  let boxChangedCount = 0;
  let timedOutCount = 0;

  for (const record of records) {
    if (record.result === 'correct') {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
    if (record.previousBox !== record.newBox) {
      boxChangedCount += 1;
    }
    if (record.timedOut) {
      timedOutCount += 1;
    }
  }

  const totalAnswered = records.length;
  const successRate =
    totalAnswered === 0 ? 0 : Math.round((correctCount / totalAnswered) * 100);
  const finishTime = endedAt ?? now;
  const durationMs = Math.max(0, finishTime - startedAt);

  return {
    totalAnswered,
    correctCount,
    wrongCount,
    successRate,
    boxChangedCount,
    timedOutCount,
    durationMs,
  };
}