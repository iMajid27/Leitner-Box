// شماره‌های مجاز جعبه در روش لایتنر
export type LeitnerBox = 1 | 2 | 3 | 4 | 5;

// واحد محاسبه فاصله مرور (روز در حالت عادی، دقیقه در حالت آزمایشی)
export type IntervalUnit = 'day' | 'minute';

// حالت‌های برگزاری جلسه مطالعه
export type StudyMode = 'normal' | 'timed';

// مراحل قطعی ماشین وضعیت جلسه مطالعه (جلوگیری از حالت‌های ناممکن)
export type StudyPhase = 'question' | 'answer' | 'completed';

// نتیجه پاسخ کاربر به هر کارت
export type AnswerResult = 'correct' | 'wrong';

// فیلتر وضعیت مرور در صفحه «همه کارت‌ها»
export type ReviewStatusFilter = 'all' | 'due' | 'upcoming';

/**
 * مجموعه فلش‌کارت‌ها (Deck)
 */
export interface Deck {
  id: string;
  name: string;
  createdAt: number;
}

/**
 * فراداده اختصاصی کارت‌های جای خالی (Cloze)
 * با کمک groupId کارت‌های ساخته شده از یک متن به هم متصل می‌مانند
 * و با blankKey هنگام ویرایش متن، وضعیت جعبه کارت‌های تغییرنکرده حفظ می‌شود.
 */
export interface ClozeMeta {
  groupId: string;
  template: string;
  blankKey: string;
  blankOrder: number;
}

/**
 * فلش‌کارت (عادی یا جای خالی)
 */
export interface Flashcard {
  id: string;
  deckId: string;
  question: string;
  answer: string;
  box: LeitnerBox;
  nextReviewAt: number;
  createdAt: number;
  cloze?: ClozeMeta;
}

/**
 * رکورد ثبت هر پاسخ در جلسه مطالعه
 * نگهداری وضعیت قبلی و جدید باعث می‌شود آمار جلسه و قابلیت Undo/Redo کاملاً دقیق باشند.
 */
export interface StudyAnswerRecord {
  cardId: string;
  result: AnswerResult;
  timedOut: boolean;
  previousBox: LeitnerBox;
  previousNextReviewAt: number;
  newBox: LeitnerBox;
  newNextReviewAt: number;
  answeredAt: number;
}

/**
 * وضعیت جلسه مطالعه (ذخیره‌شونده در LocalStorage برای ادامه پس از Reload)
 */
export interface StudySession {
  id: string;
  deckId: string;
  mode: StudyMode;
  cardIds: string[];
  currentIndex: number;
  phase: StudyPhase;
  records: StudyAnswerRecord[];
  startedAt: number;
  endedAt: number | null;
}

/**
 * تنظیمات قابل تغییر کاربر
 */
export interface AppSettings {
  intervalUnit: IntervalUnit;
  defaultStudyMode: StudyMode;
}

/**
 * کل ساختار داده‌ای که در LocalStorage ذخیره می‌شود
 */
export interface AppData {
  version: 1;
  decks: Deck[];
  cards: Flashcard[];
  activeSession: StudySession | null;
  settings: AppSettings;
}

/**
 * ساختار فایل خروجی و ورودی JSON (مجموعه‌ها و فلش‌کارت‌ها)
 */
export interface ExportPayload {
  version: 1;
  exportedAt: number;
  decks: Deck[];
  cards: Flashcard[];
}

/**
 * رکورد هر سوال در آزمون نوشتاری (بخش امتیازی — مستقل از جعبه‌های لایتنر)
 */
export interface WrittenExamItem {
  cardId: string;
  question: string;
  expectedAnswer: string;
  userAnswer: string;
  isCorrect: boolean;
}