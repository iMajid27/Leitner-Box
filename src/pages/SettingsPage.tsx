import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useApp } from '../context/appContext';
import { LEITNER_INTERVALS } from '../domain/leitner';
import type { IntervalUnit, LeitnerBox, StudyMode } from '../types/models';

const LEITNER_BOXES: readonly LeitnerBox[] = [1, 2, 3, 4, 5];

type ImportFeedback =
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string }
  | null;

export function SettingsPage() {
  const {
    decks,
    cards,
    settings,
    updateSettings,
    exportJson,
    importJsonText,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<ImportFeedback>(null);

  const handleIntervalUnitChange = (intervalUnit: IntervalUnit) => {
    updateSettings({ intervalUnit });
  };

  const handleDefaultModeChange = (defaultStudyMode: StudyMode) => {
    updateSettings({ defaultStudyMode });
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setImportFeedback(null);
    setIsImporting(true);

    try {
      const rawText = await file.text();
      const result = importJsonText(rawText);

      if (!result.ok) {
        setImportFeedback({
          kind: 'error',
          message: `ورود فایل ناموفق بود (داده‌های فعلی بدون تغییر ماندند): ${result.error}`,
        });
      } else {
        setImportFeedback({
          kind: 'success',
          message: `پشتیبان با موفقیت وارد شد: ${result.decksCount} مجموعه و ${result.cardsCount} فلش‌کارت جایگزین شدند.`,
        });
      }
    } catch {
      setImportFeedback({
        kind: 'error',
        message: 'خواندن فایل انتخاب‌شده با خطا روبه‌رو شد. داده‌های فعلی تغییر نکردند.',
      });
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const unitLabel = settings.intervalUnit === 'minute' ? 'دقیقه' : 'روز';

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">تنظیمات</h1>
          <p className="page-subtitle">
            واحد زمان‌بندی مرور لایتنر، حالت پیش‌فرض جلسه مطالعه و پشتیبان‌گیری JSON را مدیریت کنید.
          </p>
        </div>
      </div>

      {/* تنظیم واحد زمان‌بندی لایتنر (عادی در برابر حالت آزمایشی) */}
      <section className="panel stack">
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
            زمان‌بندی جعبه لایتنر (حالت آزمایشی)
          </h2>
          <p className="field-hint" style={{ margin: '0.25rem 0 0' }}>
            برای آزمایش سریع الگوریتم لایتنر می‌توانید فاصله مرور جعبه‌ها را به‌جای روز بر حسب دقیقه قرار دهید.
          </p>
        </div>

        <div className="tabs" role="radiogroup" aria-label="واحد فاصله مرور">
          <button
            type="button"
            role="radio"
            aria-checked={settings.intervalUnit === 'day'}
            className={`tab-btn ${
              settings.intervalUnit === 'day' ? 'tab-btn-active' : ''
            }`}
            onClick={() => handleIntervalUnitChange('day')}
          >
            حالت عادی (بر حسب روز)
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={settings.intervalUnit === 'minute'}
            className={`tab-btn ${
              settings.intervalUnit === 'minute' ? 'tab-btn-active' : ''
            }`}
            onClick={() => handleIntervalUnitChange('minute')}
          >
            حالت آزمایشی (بر حسب دقیقه)
          </button>
        </div>

        <div className="row" style={{ gap: 'var(--space-2)' }}>
          {LEITNER_BOXES.map((box) => (
            <span key={box} className="badge badge-neutral">
              جعبه {box}: {LEITNER_INTERVALS[box]} {unitLabel}
            </span>
          ))}
        </div>
      </section>

      {/* تنظیم حالت پیش‌فرض جلسه مطالعه */}
      <section className="panel stack">
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
            حالت پیش‌فرض جلسه مطالعه
          </h2>
          <p className="field-hint" style={{ margin: '0.25rem 0 0' }}>
            در هر زمان هنگام شروع مطالعه همچنان می‌توانید بین حالت عادی و زمان‌دار (۱۵ ثانیه) انتخاب کنید.
          </p>
        </div>

        <div className="tabs" role="radiogroup" aria-label="حالت پیش‌فرض مطالعه">
          <button
            type="button"
            role="radio"
            aria-checked={settings.defaultStudyMode === 'normal'}
            className={`tab-btn ${
              settings.defaultStudyMode === 'normal' ? 'tab-btn-active' : ''
            }`}
            onClick={() => handleDefaultModeChange('normal')}
          >
            حالت عادی (همراه با Undo/Redo)
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={settings.defaultStudyMode === 'timed'}
            className={`tab-btn ${
              settings.defaultStudyMode === 'timed' ? 'tab-btn-active' : ''
            }`}
            onClick={() => handleDefaultModeChange('timed')}
          >
            حالت زمان‌دار (۱۵ ثانیه برای هر کارت)
          </button>
        </div>
      </section>

      {/* خروجی و ورود JSON */}
      <section className="panel stack">
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
            ورود و خروج فایل JSON
          </h2>
          <p className="field-hint" style={{ margin: '0.25rem 0 0' }}>
            از مجموعه‌ها و فلش‌کارت‌های خود فایل پشتیبان JSON بگیرید یا فایل قبلی را بازیابی کنید. فایل نامعتبر پذیرفته نمی‌شود و داده‌های فعلی را تغییر نمی‌دهد.
          </p>
        </div>

        <div className="row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={exportJson}
            disabled={decks.length === 0 && cards.length === 0}
          >
            دانلود خروجی JSON ({decks.length} مجموعه، {cards.length} کارت)
          </button>

          <label
            htmlFor="json-import-input"
            className={`btn btn-secondary ${isImporting ? 'disabled' : ''}`}
          >
            {isImporting ? 'در حال بررسی فایل...' : 'ورود فایل JSON'}
          </label>
          <input
            ref={fileInputRef}
            id="json-import-input"
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            disabled={isImporting}
            onChange={handleFileChange}
          />
        </div>

        {importFeedback && (
          <div
            className={`alert ${
              importFeedback.kind === 'success' ? 'alert-success' : 'alert-error'
            }`}
            role="alert"
          >
            <span>{importFeedback.message}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setImportFeedback(null)}
            >
              بستن
            </button>
          </div>
        )}
      </section>
    </div>
  );
}