import type { Flashcard } from '../types/models';
import { generateId } from './leitner';

export interface ParsedClozeBlank {
  text: string;
  start: number;
  end: number;
  blankKey: string;
  order: number;
}

export type ClozeParseResult =
  | { ok: true; template: string; blanks: ParsedClozeBlank[] }
  | { ok: false; error: string };

export type ClozeCreateResult =
  | { ok: true; groupId: string; cards: Flashcard[] }
  | { ok: false; error: string };

export type ClozeUpdateResult =
  | {
      ok: true;
      cards: Flashcard[];
      removedCardIds: string[];
      addedCount: number;
      preservedCount: number;
    }
  | { ok: false; error: string };

/**
 * تجزیه و اعتبارسنجی متن کارت جای خالی با قالب [[متن]]
 */
export function parseClozeTemplate(rawTemplate: string): ClozeParseResult {
  const template = rawTemplate.trim();

  if (template.length === 0) {
    return { ok: false, error: 'متن کارت جای خالی نمی‌تواند خالی باشد.' };
  }

  const blanks: ParsedClozeBlank[] = [];
  const occurrenceCounter = new Map<string, number>();

  let i = 0;
  let inBlank = false;
  let blankStart = -1;

  while (i < template.length) {
    const twoChars = template.slice(i, i + 2);

    if (!inBlank) {
      if (twoChars === '[[') {
        inBlank = true;
        blankStart = i;
        i += 2;
        continue;
      }
      if (twoChars === ']]') {
        return {
          ok: false,
          error: 'علامت بستن ]] بدون [[ متناظر در متن وجود دارد.',
        };
      }
      i += 1;
    } else {
      if (twoChars === '[[') {
        return {
          ok: false,
          error: 'استفاده تودرتو از [[ ]] مجاز نیست.',
        };
      }
      if (twoChars === ']]') {
        const innerText = template.slice(blankStart + 2, i).trim();
        if (innerText.length === 0) {
          return {
            ok: false,
            error: 'عبارت داخل [[ ]] نمی‌تواند خالی باشد.',
          };
        }

        const count = occurrenceCounter.get(innerText) ?? 0;
        occurrenceCounter.set(innerText, count + 1);

        blanks.push({
          text: innerText,
          start: blankStart,
          end: i + 2,
          blankKey: `${innerText}::${count}`,
          order: blanks.length,
        });

        inBlank = false;
        blankStart = -1;
        i += 2;
        continue;
      }
      i += 1;
    }
  }

  if (inBlank) {
    return {
      ok: false,
      error: 'یک جای خالی با [[ باز شده ولی با ]] بسته نشده است.',
    };
  }

  if (blanks.length === 0) {
    return {
      ok: false,
      error: 'متن باید حداقل یک جای خالی با قالب [[متن]] داشته باشد.',
    };
  }

  return { ok: true, template, blanks };
}

/**
 * تولید متن سوال برای یک جای خالی مشخص:
 * فقط همان جای خالی به شکل [...] پنهان می‌شود و بقیه متن بدون [[ ]] نمایش داده می‌شوند.
 */
export function buildClozeQuestion(
  template: string,
  blanks: readonly ParsedClozeBlank[],
  targetIndex: number
): string {
  let result = '';
  let cursor = 0;

  for (let i = 0; i < blanks.length; i += 1) {
    const blank = blanks[i];
    result += template.slice(cursor, blank.start);
    result += i === targetIndex ? '[...]' : blank.text;
    cursor = blank.end;
  }

  result += template.slice(cursor);
  return result.trim();
}

/**
 * ساخت مجموعه کارت‌های جدید از یک متن جای خالی
 */
export function createClozeCardsFromTemplate(
  deckId: string,
  rawTemplate: string,
  now: number = Date.now()
): ClozeCreateResult {
  const parsed = parseClozeTemplate(rawTemplate);
  if (!parsed.ok) {
    return parsed;
  }

  const groupId = generateId();
  const cards: Flashcard[] = parsed.blanks.map((blank, index) => ({
    id: generateId(),
    deckId,
    question: buildClozeQuestion(parsed.template, parsed.blanks, index),
    answer: blank.text,
    box: 1,
    nextReviewAt: now,
    createdAt: now + index,
    cloze: {
      groupId,
      template: parsed.template,
      blankKey: blank.blankKey,
      blankOrder: blank.order,
    },
  }));

  return { ok: true, groupId, cards };
}

/**
 * ویرایش متن یک گروه کارت جای خالی با حفظ جعبه و زمان مرور کارت‌های بدون تغییر
 */
export function updateClozeCardsFromTemplate(
  existingGroupCards: readonly Flashcard[],
  deckId: string,
  groupId: string,
  rawTemplate: string,
  now: number = Date.now()
): ClozeUpdateResult {
  const parsed = parseClozeTemplate(rawTemplate);
  if (!parsed.ok) {
    return parsed;
  }

  const existingByKey = new Map<string, Flashcard>();
  for (const card of existingGroupCards) {
    if (card.cloze) {
      existingByKey.set(card.cloze.blankKey, card);
    }
  }

  const nextCards: Flashcard[] = [];
  const keptIds = new Set<string>();
  let addedCount = 0;
  let preservedCount = 0;

  parsed.blanks.forEach((blank, index) => {
    const question = buildClozeQuestion(parsed.template, parsed.blanks, index);
    const existing = existingByKey.get(blank.blankKey);

    if (existing) {
      keptIds.add(existing.id);
      preservedCount += 1;
      nextCards.push({
        ...existing,
        question,
        answer: blank.text,
        cloze: {
          groupId,
          template: parsed.template,
          blankKey: blank.blankKey,
          blankOrder: blank.order,
        },
      });
    } else {
      addedCount += 1;
      nextCards.push({
        id: generateId(),
        deckId,
        question,
        answer: blank.text,
        box: 1,
        nextReviewAt: now,
        createdAt: now + index,
        cloze: {
          groupId,
          template: parsed.template,
          blankKey: blank.blankKey,
          blankOrder: blank.order,
        },
      });
    }
  });

  const removedCardIds = existingGroupCards
    .filter((card) => !keptIds.has(card.id))
    .map((card) => card.id);

  return {
    ok: true,
    cards: nextCards,
    removedCardIds,
    addedCount,
    preservedCount,
  };
}