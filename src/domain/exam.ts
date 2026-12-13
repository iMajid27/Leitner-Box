import type { Flashcard, WrittenExamItem } from '../types/models';

export interface WrittenExamSummary {
  total: number;
  correctCount: number;
  wrongCount: number;
  accuracyPercent: number;
  mistakes: WrittenExamItem[];
}

/**
 * مقایسه پاسخ کاربر با پاسخ درست با نادیده گرفتن فاصله‌های ابتدا و انتها
 */
export function isWrittenAnswerCorrect(
  userAnswer: string,
  expectedAnswer: string
): boolean {
  return userAnswer.trim() === expectedAnswer.trim();
}

/**
 * ثبت و تصحیح یک سوال آزمون نوشتاری بدون تغییر وضعیت لایتنر کارت
 */
export function evaluateWrittenExamCard(
  card: Flashcard,
  userAnswer: string
): WrittenExamItem {
  return {
    cardId: card.id,
    question: card.question,
    expectedAnswer: card.answer,
    userAnswer,
    isCorrect: isWrittenAnswerCorrect(userAnswer, card.answer),
  };
}

/**
 * محاسبه آمار نهایی و فهرست اشتباهات آزمون نوشتاری
 */
export function calculateWrittenExamSummary(
  items: readonly WrittenExamItem[]
): WrittenExamSummary {
  const mistakes: WrittenExamItem[] = [];
  let correctCount = 0;

  for (const item of items) {
    if (item.isCorrect) {
      correctCount += 1;
    } else {
      mistakes.push(item);
    }
  }

  const total = items.length;
  const wrongCount = mistakes.length;
  const accuracyPercent =
    total === 0 ? 0 : Math.round((correctCount / total) * 100);

  return {
    total,
    correctCount,
    wrongCount,
    accuracyPercent,
    mistakes,
  };
}