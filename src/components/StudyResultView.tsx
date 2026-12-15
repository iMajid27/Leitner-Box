import { formatDuration } from '../domain/format';
import { calculateStudySummary } from '../domain/leitner';
import type { StudySession } from '../types/models';

interface StudyResultViewProps {
  session: StudySession;
  deckName: string;
  onBackToDecks: () => void;
  onOpenDeck: () => void;
  onChooseAnotherDeck?: () => void;
}

export function StudyResultView({
  session,
  deckName,
  onBackToDecks,
  onOpenDeck,
  onChooseAnotherDeck,
}: StudyResultViewProps) {
  const summary = calculateStudySummary(
    session.records,
    session.startedAt,
    session.endedAt
  );

  const unansweredCount = Math.max(
    0,
    session.cardIds.length - summary.totalAnswered
  );

  return (
    <div className="study-container">
      <section className="panel stack">
        <div className="row-between">
          <div>
            <h1 className="page-title">نتیجه جلسه مطالعه</h1>
            <p className="page-subtitle">
              مجموعه: {deckName} — حالت:{' '}
              {session.mode === 'timed' ? 'زمان‌دار (۱۵ ثانیه)' : 'عادی'}
            </p>
          </div>
          <span
            className={`badge ${
              summary.successRate >= 70
                ? 'badge-success'
                : summary.successRate >= 40
                  ? 'badge-warning'
                  : 'badge-danger'
            }`}
          >
            درصد موفقیت: {summary.successRate}٪
          </span>
        </div>

        <div className="stats-grid">
          <div className="stat-tile">
            <span
              className="stat-value"
              style={{ color: 'var(--color-success)' }}
            >
              {summary.correctCount}
            </span>
            <span className="stat-label">پاسخ درست</span>
          </div>

          <div className="stat-tile">
            <span
              className="stat-value"
              style={{ color: 'var(--color-danger)' }}
            >
              {summary.wrongCount}
            </span>
            <span className="stat-label">پاسخ غلط</span>
          </div>

          <div className="stat-tile">
            <span className="stat-value">{summary.successRate}٪</span>
            <span className="stat-label">درصد موفقیت</span>
          </div>

          <div className="stat-tile">
            <span className="stat-value">
              {formatDuration(summary.durationMs)}
            </span>
            <span className="stat-label">مدت جلسه</span>
          </div>

          <div className="stat-tile">
            <span className="stat-value">{summary.boxChangedCount}</span>
            <span className="stat-label">تغییر جعبه</span>
          </div>

          {session.mode === 'timed' && (
            <div className="stat-tile">
              <span
                className="stat-value"
                style={{ color: 'var(--color-warning)' }}
              >
                {summary.timedOutCount}
              </span>
              <span className="stat-label">پایان زمان</span>
            </div>
          )}
        </div>

        {unansweredCount > 0 && (
          <div className="alert alert-info" role="status">
            <span>
              جلسه زودتر به پایان رسید. وضعیت {unansweredCount} کارت پاسخ‌داده‌نشده بدون تغییر باقی ماند.
            </span>
          </div>
        )}

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {onChooseAnotherDeck && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onChooseAnotherDeck}
            >
              انتخاب مجموعه دیگر
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onOpenDeck}
          >
            مشاهده کارت‌های مجموعه
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onBackToDecks}
          >
            بازگشت به مجموعه‌ها
          </button>
        </div>
      </section>
    </div>
  );
}