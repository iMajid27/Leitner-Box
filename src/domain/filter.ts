import type { Flashcard, ReviewStatusFilter } from '../types/models';
import { isCardDue } from './leitner';

export interface CardFilterCriteria {
  query: string;
  status: ReviewStatusFilter;
  deckId?: string;
}

/**
 * فیلتر و جست‌وجوی ترکیبی روی فهرست کارت‌ها بدون تغییر دادن آرایه اصلی
 */
export function filterFlashcards(
  cards: readonly Flashcard[],
  criteria: CardFilterCriteria,
  now: number = Date.now()
): Flashcard[] {
  const normalizedQuery = criteria.query.trim().toLowerCase();

  return cards.filter((card) => {
    if (criteria.deckId && card.deckId !== criteria.deckId) {
      return false;
    }

    if (criteria.status === 'due' && !isCardDue(card, now)) {
      return false;
    }

    if (criteria.status === 'upcoming' && isCardDue(card, now)) {
      return false;
    }

    if (normalizedQuery.length > 0) {
      const matchesQuestion = card.question.toLowerCase().includes(normalizedQuery);
      const matchesAnswer = card.answer.toLowerCase().includes(normalizedQuery);
      if (!matchesQuestion && !matchesAnswer) {
        return false;
      }
    }

    return true;
  });
}