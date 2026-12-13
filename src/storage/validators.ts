import type {
  AnswerResult,
  AppData,
  AppSettings,
  ClozeMeta,
  Deck,
  Flashcard,
  IntervalUnit,
  LeitnerBox,
  StudyAnswerRecord,
  StudyMode,
  StudyPhase,
  StudySession,
} from '../types/models';

export const DEFAULT_SETTINGS: AppSettings = {
  intervalUnit: 'day',
  defaultStudyMode: 'normal',
};

export function createDefaultAppData(): AppData {
  return {
    version: 1,
    decks: [],
    cards: [],
    activeSession: null,
    settings: { ...DEFAULT_SETTINGS },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isLeitnerBox(value: unknown): value is LeitnerBox {
  return (
    value === 1 ||
    value === 2 ||
    value === 3 ||
    value === 4 ||
    value === 5
  );
}

function isIntervalUnit(value: unknown): value is IntervalUnit {
  return value === 'day' || value === 'minute';
}

function isStudyMode(value: unknown): value is StudyMode {
  return value === 'normal' || value === 'timed';
}

function isStudyPhase(value: unknown): value is StudyPhase {
  return value === 'question' || value === 'answer' || value === 'completed';
}

function isAnswerResult(value: unknown): value is AnswerResult {
  return value === 'correct' || value === 'wrong';
}

function parseDeck(raw: unknown): Deck | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.name) ||
    !isFiniteNumber(raw.createdAt)
  ) {
    return null;
  }

  return {
    id: raw.id.trim(),
    name: raw.name.trim(),
    createdAt: raw.createdAt,
  };
}

function parseClozeMeta(raw: unknown): ClozeMeta | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (
    !isNonEmptyString(raw.groupId) ||
    !isNonEmptyString(raw.template) ||
    !isNonEmptyString(raw.blankKey) ||
    !isFiniteNumber(raw.blankOrder) ||
    !Number.isInteger(raw.blankOrder) ||
    raw.blankOrder < 0
  ) {
    return null;
  }

  return {
    groupId: raw.groupId.trim(),
    template: raw.template.trim(),
    blankKey: raw.blankKey.trim(),
    blankOrder: raw.blankOrder,
  };
}

function parseFlashcard(raw: unknown): Flashcard | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.deckId) ||
    !isNonEmptyString(raw.question) ||
    !isNonEmptyString(raw.answer) ||
    !isLeitnerBox(raw.box) ||
    !isFiniteNumber(raw.nextReviewAt) ||
    !isFiniteNumber(raw.createdAt)
  ) {
    return null;
  }

  let cloze: ClozeMeta | undefined;
  if (raw.cloze !== undefined) {
    const parsedCloze = parseClozeMeta(raw.cloze);
    if (!parsedCloze) {
      return null;
    }
    cloze = parsedCloze;
  }

  return {
    id: raw.id.trim(),
    deckId: raw.deckId.trim(),
    question: raw.question.trim(),
    answer: raw.answer.trim(),
    box: raw.box,
    nextReviewAt: raw.nextReviewAt,
    createdAt: raw.createdAt,
    ...(cloze ? { cloze } : {}),
  };
}

function parseStudyAnswerRecord(raw: unknown): StudyAnswerRecord | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (
    !isNonEmptyString(raw.cardId) ||
    !isAnswerResult(raw.result) ||
    typeof raw.timedOut !== 'boolean' ||
    !isLeitnerBox(raw.previousBox) ||
    !isFiniteNumber(raw.previousNextReviewAt) ||
    !isLeitnerBox(raw.newBox) ||
    !isFiniteNumber(raw.newNextReviewAt) ||
    !isFiniteNumber(raw.answeredAt)
  ) {
    return null;
  }

  return {
    cardId: raw.cardId.trim(),
    result: raw.result,
    timedOut: raw.timedOut,
    previousBox: raw.previousBox,
    previousNextReviewAt: raw.previousNextReviewAt,
    newBox: raw.newBox,
    newNextReviewAt: raw.newNextReviewAt,
    answeredAt: raw.answeredAt,
  };
}

function parseStudySession(
  raw: unknown,
  validDeckIds: ReadonlySet<string>,
  validCardIds: ReadonlySet<string>
): StudySession | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.deckId) ||
    !validDeckIds.has(raw.deckId.trim()) ||
    !isStudyMode(raw.mode) ||
    !Array.isArray(raw.cardIds) ||
    !isFiniteNumber(raw.currentIndex) ||
    !Number.isInteger(raw.currentIndex) ||
    !isStudyPhase(raw.phase) ||
    !Array.isArray(raw.records) ||
    !isFiniteNumber(raw.startedAt)
  ) {
    return null;
  }

  if (raw.endedAt !== null && !isFiniteNumber(raw.endedAt)) {
    return null;
  }

  const cardIds: string[] = [];
  for (const item of raw.cardIds) {
    if (!isNonEmptyString(item) || !validCardIds.has(item.trim())) {
      return null;
    }
    cardIds.push(item.trim());
  }

  if (cardIds.length === 0) {
    return null;
  }

  if (raw.currentIndex < 0 || raw.currentIndex > cardIds.length) {
    return null;
  }

  if (raw.phase !== 'completed' && raw.currentIndex >= cardIds.length) {
    return null;
  }

  const records: StudyAnswerRecord[] = [];
  for (const item of raw.records) {
    const parsed = parseStudyAnswerRecord(item);
    if (!parsed) {
      return null;
    }
    records.push(parsed);
  }

  return {
    id: raw.id.trim(),
    deckId: raw.deckId.trim(),
    mode: raw.mode,
    cardIds,
    currentIndex: raw.currentIndex,
    phase: raw.phase,
    records,
    startedAt: raw.startedAt,
    endedAt: raw.endedAt,
  };
}

function sanitizeSettings(
  raw: unknown,
  warnings: string[]
): AppSettings {
  if (!isRecord(raw)) {
    if (raw !== undefined) {
      warnings.push('ساختار تنظیمات نامعتبر بود و به حالت پیش‌فرض بازگردانده شد.');
    }
    return { ...DEFAULT_SETTINGS };
  }

  const intervalUnit = isIntervalUnit(raw.intervalUnit)
    ? raw.intervalUnit
    : DEFAULT_SETTINGS.intervalUnit;

  const defaultStudyMode = isStudyMode(raw.defaultStudyMode)
    ? raw.defaultStudyMode
    : DEFAULT_SETTINGS.defaultStudyMode;

  if (
    raw.intervalUnit !== undefined &&
    !isIntervalUnit(raw.intervalUnit)
  ) {
    warnings.push('واحد زمانی تنظیمات نامعتبر بود و به روز بازگردانده شد.');
  }

  if (
    raw.defaultStudyMode !== undefined &&
    !isStudyMode(raw.defaultStudyMode)
  ) {
    warnings.push('حالت پیش‌فرض جلسه مطالعه نامعتبر بود و به حالت عادی بازگردانده شد.');
  }

  return { intervalUnit, defaultStudyMode };
}

export interface SanitizeResult {
  data: AppData;
  warnings: string[];
}

/**
 * پاک‌سازی امن داده‌های خوانده‌شده از LocalStorage:
 * در برابر داده‌های ناقص یا خراب بدون خطا اجرا می‌شود و بخش‌های نامعتبر را حذف می‌کند.
 */
export function sanitizeAppData(raw: unknown): SanitizeResult {
  if (!isRecord(raw)) {
    return {
      data: createDefaultAppData(),
      warnings: ['داده‌های ذخیره‌شده در حافظه مرورگر نامعتبر بودند و بازنشانی شدند.'],
    };
  }

  const warnings: string[] = [];

  // ۱. پاک‌سازی مجموعه‌ها
  const decks: Deck[] = [];
  const deckIds = new Set<string>();
  const deckNames = new Set<string>();

  if (Array.isArray(raw.decks)) {
    let droppedDecks = 0;
    for (const item of raw.decks) {
      const parsed = parseDeck(item);
      if (!parsed) {
        droppedDecks += 1;
        continue;
      }
      const normalizedName = parsed.name.toLowerCase();
      if (deckIds.has(parsed.id) || deckNames.has(normalizedName)) {
        droppedDecks += 1;
        continue;
      }
      deckIds.add(parsed.id);
      deckNames.add(normalizedName);
      decks.push(parsed);
    }
    if (droppedDecks > 0) {
      warnings.push(`${droppedDecks} مجموعه نامعتبر یا تکراری از حافظه نادیده گرفته شد.`);
    }
  } else if (raw.decks !== undefined) {
    warnings.push('فهرست مجموعه‌ها در حافظه نامعتبر بود و خالی در نظر گرفته شد.');
  }

  // ۲. پاک‌سازی فلش‌کارت‌ها
  const cards: Flashcard[] = [];
  const cardIds = new Set<string>();

  if (Array.isArray(raw.cards)) {
    let droppedCards = 0;
    for (const item of raw.cards) {
      const parsed = parseFlashcard(item);
      if (!parsed || !deckIds.has(parsed.deckId) || cardIds.has(parsed.id)) {
        droppedCards += 1;
        continue;
      }
      cardIds.add(parsed.id);
      cards.push(parsed);
    }
    if (droppedCards > 0) {
      warnings.push(`${droppedCards} کارت نامعتبر یا بدون مجموعه معتبر از حافظه نادیده گرفته شد.`);
    }
  } else if (raw.cards !== undefined) {
    warnings.push('فهرست فلش‌کارت‌ها در حافظه نامعتبر بود و خالی در نظر گرفته شد.');
  }

  // ۳. پاک‌سازی جلسه مطالعه نیمه‌تمام
  let activeSession: StudySession | null = null;
  if (raw.activeSession !== undefined && raw.activeSession !== null) {
    const parsedSession = parseStudySession(raw.activeSession, deckIds, cardIds);
    if (parsedSession) {
      activeSession = parsedSession;
    } else {
      warnings.push('جلسه مطالعه ذخیره‌شده ناقص یا نامعتبر بود و پاک شد.');
    }
  }

  // ۴. پاک‌سازی تنظیمات
  const settings = sanitizeSettings(raw.settings, warnings);

  return {
    data: {
      version: 1,
      decks,
      cards,
      activeSession,
      settings,
    },
    warnings,
  };
}

export type ImportValidationResult =
  | { ok: true; decks: Deck[]; cards: Flashcard[] }
  | { ok: false; error: string };

/**
 * اعتبارسنجی سخت‌گیرانه (همه یا هیچ) برای ورود فایل JSON
 * در صورت کوچک‌ترین خطا، کل فایل رد می‌شود و داده فعلی کاربر دست نخورده می‌ماند.
 */
export function parseAndValidateImportJson(
  rawText: string
): ImportValidationResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'فایل انتخاب‌شده ساختار JSON معتبر ندارد.' };
  }

  if (!isRecord(parsedJson)) {
    return { ok: false, error: 'ساختار ریشه فایل JSON باید یک شیء معتبر باشد.' };
  }

  if (!Array.isArray(parsedJson.decks) || !Array.isArray(parsedJson.cards)) {
    return {
      ok: false,
      error: 'فایل JSON باید شامل دو آرایه decks و cards باشد.',
    };
  }

  const decks: Deck[] = [];
  const deckIds = new Set<string>();
  const deckNames = new Set<string>();

  for (let i = 0; i < parsedJson.decks.length; i += 1) {
    const deck = parseDeck(parsedJson.decks[i]);
    if (!deck) {
      return {
        ok: false,
        error: `مجموعه شماره ${i + 1} در فایل نامعتبر یا دارای فیلد ناقص است.`,
      };
    }

    const normalizedName = deck.name.toLowerCase();
    if (deckIds.has(deck.id)) {
      return {
        ok: false,
        error: `شناسه تکراری در مجموعه‌ها یافت شد (${deck.id}).`,
      };
    }
    if (deckNames.has(normalizedName)) {
      return {
        ok: false,
        error: `نام مجموعه تکراری در فایل یافت شد («${deck.name}»).`,
      };
    }

    deckIds.add(deck.id);
    deckNames.add(normalizedName);
    decks.push(deck);
  }

  const cards: Flashcard[] = [];
  const cardIds = new Set<string>();

  for (let i = 0; i < parsedJson.cards.length; i += 1) {
    const card = parseFlashcard(parsedJson.cards[i]);
    if (!card) {
      return {
        ok: false,
        error: `کارت شماره ${i + 1} در فایل نامعتبر است (مثلاً نبودن جعبه معتبر ۱ تا ۵ یا خالی بودن سوال/پاسخ).`,
      };
    }
    if (cardIds.has(card.id)) {
      return {
        ok: false,
        error: `شناسه تکراری در کارت‌ها یافت شد (${card.id}).`,
      };
    }
    if (!deckIds.has(card.deckId)) {
      return {
        ok: false,
        error: `کارت شماره ${i + 1} به مجموعه‌ای اشاره می‌کند که در فایل وجود ندارد.`,
      };
    }

    cardIds.add(card.id);
    cards.push(card);
  }

  return { ok: true, decks, cards };
}