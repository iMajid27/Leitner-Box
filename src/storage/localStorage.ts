import type { AppData, Deck, ExportPayload, Flashcard } from '../types/models';
import { createDefaultAppData, sanitizeAppData } from './validators';

export const STORAGE_KEY = 'leitner_box_data_v1';

export interface LoadAppDataResult {
  data: AppData;
  warnings: string[];
}

export type SaveAppDataResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * خواندن امن تمام اطلاعات از LocalStorage
 */
export function loadAppData(): LoadAppDataResult {
  if (typeof window === 'undefined') {
    return { data: createDefaultAppData(), warnings: [] };
  }

  let rawText: string | null = null;
  try {
    rawText = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return {
      data: createDefaultAppData(),
      warnings: ['دسترسی به LocalStorage مرورگر امکان‌پذیر نیست.'],
    };
  }

  if (rawText === null || rawText.trim().length === 0) {
    return { data: createDefaultAppData(), warnings: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      data: createDefaultAppData(),
      warnings: ['JSON ذخیره‌شده در LocalStorage خراب بود و برنامه با حالت پیش‌فرض آغاز شد.'],
    };
  }

  return sanitizeAppData(parsed);
}

/**
 * ذخیره خودکار تمام اطلاعات در LocalStorage
 */
export function saveAppData(data: AppData): SaveAppDataResult {
  if (typeof window === 'undefined') {
    return { ok: true };
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'ذخیره اطلاعات در LocalStorage با خطا روبه‌رو شد (ممکن است حافظه پر یا دسترسی محدود باشد).',
    };
  }
}

/**
 * ساخت ساختار استاندارد خروجی JSON از مجموعه‌ها و فلش‌کارت‌ها
 */
export function createExportPayload(
  decks: readonly Deck[],
  cards: readonly Flashcard[],
  now: number = Date.now()
): ExportPayload {
  return {
    version: 1,
    exportedAt: now,
    decks: [...decks],
    cards: [...cards],
  };
}

/**
 * تبدیل داده‌ها به رشته JSON خوانا
 */
export function serializeExportPayload(
  decks: readonly Deck[],
  cards: readonly Flashcard[],
  now: number = Date.now()
): string {
  return JSON.stringify(createExportPayload(decks, cards, now), null, 2);
}

/**
 * دانلود فایل JSON خروجی در مرورگر
 */
export function downloadJsonExport(
  decks: readonly Deck[],
  cards: readonly Flashcard[]
): void {
  const jsonText = serializeExportPayload(decks, cards);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `leitner-backup-${dateStamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}