import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StudyResultView } from '../components/StudyResultView';
import { StudyTimer } from '../components/StudyTimer';
import { useApp } from '../context/appContext';
import { formatDateTime, formatRelativeReviewTime } from '../domain/format';
import { getDeckStats } from '../domain/leitner';
import type { AnswerResult, StudyMode } from '../types/models';

export function StudyPage() {
  const navigate = useNavigate();
  const {
    decks,
    cards,
    activeSession,
    settings,
    canUndo,
    canRedo,
    startSession,
    revealAnswer,
    answerCurrentCard,
    finishSessionEarly,
    clearSession,
    undoLastAnswer,
    redoLastAnswer,
  } = useApp();

  const [now, setNow] = useState<number>(() => Date.now());
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  // به‌روزرسانی دوره‌ای وضعیت سررسید مجموعه‌ها وقتی جلسه‌ای باز نیست
  useEffect(() => {
    if (activeSession !== null) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 15_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [activeSession]);

  const currentDeck = useMemo(() => {
    if (!activeSession) {
      return null;
    }
    return decks.find((deck) => deck.id === activeSession.deckId) ?? null;
  }, [activeSession, decks]);

  const currentCard = useMemo(() => {
    if (!activeSession || activeSession.phase === 'completed') {
      return null;
    }
    const cardId = activeSession.cardIds[activeSession.currentIndex];
    if (!cardId) {
      return null;
    }
    return cards.find((card) => card.id === cardId) ?? null;
  }, [activeSession, cards]);

  const activeCardId = currentCard?.id ?? null;

  const handleTimeout = useCallback(() => {
    if (!activeCardId) {
      return;
    }
    answerCurrentCard(activeCardId, 'wrong', true);
  }, [activeCardId, answerCurrentCard]);

  const handleManualAnswer = (result: AnswerResult) => {
    if (!activeCardId) {
      return;
    }
    answerCurrentCard(activeCardId, result, false);
  };

  const handleStartFromList = (deckId: string, mode: StudyMode) => {
    setStartError(null);
    const res = startSession(deckId, mode);
    if (!res.ok) {
      const nextTimeText =
        res.nextReviewAt != null
          ? ` نزدیک‌ترین مرور بعدی: ${formatRelativeReviewTime(res.nextReviewAt, now)} (${formatDateTime(res.nextReviewAt)}).`
          : '';
      setStartError(`${res.error}${nextTimeText}`);
    }
  };

  // حالت ۱: هیچ جلسه فعال یا تکمیل‌شده‌ای وجود ندارد -> انتخاب مجموعه برای شروع
  if (!activeSession) {
    return (
      <div className="stack">
        <div className="page-header">
          <div>
            <h1 className="page-title">جلسه مطالعه</h1>
            <p className="page-subtitle">
              یک مجموعه دارای کارت سررسیدشده را انتخاب کنید تا مرور به ترتیب قدیمی‌ترین زمان مرور آغاز شود.
            </p>
          </div>
        </div>

        {startError && (
          <div className="alert alert-warning" role="alert">
            <span>{startError}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setStartError(null)}
            >
              بستن
            </button>
          </div>
        )}

        {decks.length === 0 ? (
          <div className="empty-state">
            <h2 className="empty-state-title">هیچ مجموعه‌ای برای مطالعه وجود ندارد</h2>
            <p className="empty-state-text">
              ابتدا از بخش مجموعه‌ها یک مجموعه بسازید و چند فلش‌کارت به آن اضافه کنید.
            </p>
            <Link to="/" className="btn btn-primary">
              رفتن به مجموعه‌ها
            </Link>
          </div>
        ) : (
          <section className="grid-cards">
            {decks.map((deck) => {
              const stats = getDeckStats(cards, deck.id, now);
              return (
                <article key={deck.id} className="panel stack">
                  <div className="row-between">
                    <strong style={{ fontSize: 'var(--text-lg)' }}>
                      {deck.name}
                    </strong>
                    <span
                      className={`badge ${
                        stats.dueCards > 0 ? 'badge-primary' : 'badge-success'
                      }`}
                    >
                      آماده مرور: {stats.dueCards}
                    </span>
                  </div>

                  {stats.totalCards === 0 ? (
                    <p className="field-hint" style={{ margin: 0 }}>
                      این مجموعه هنوز کارتی ندارد.
                    </p>
                  ) : stats.dueCards === 0 && stats.nextReviewAt !== null ? (
                    <p className="field-hint" style={{ margin: 0 }}>
                      نزدیک‌ترین مرور بعدی:{' '}
                      {formatRelativeReviewTime(stats.nextReviewAt, now)} (
                      {formatDateTime(stats.nextReviewAt)})
                    </p>
                  ) : (
                    <p className="field-hint" style={{ margin: 0 }}>
                      از مجموع {stats.totalCards} کارت، {stats.dueCards} کارت آماده مرور است.
                    </p>
                  )}

                  <div className="row" style={{ marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={stats.dueCards === 0}
                      onClick={() =>
                        handleStartFromList(deck.id, settings.defaultStudyMode)
                      }
                    >
                      شروع (
                      {settings.defaultStudyMode === 'timed' ? 'زمان‌دار' : 'عادی'})
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={stats.dueCards === 0}
                      onClick={() =>
                        handleStartFromList(
                          deck.id,
                          settings.defaultStudyMode === 'timed' ? 'normal' : 'timed'
                        )
                      }
                    >
                      {settings.defaultStudyMode === 'timed'
                        ? 'حالت عادی'
                        : 'زمان‌دار (۱۵ ثانیه)'}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    );
  }

  // حالت ۲: جلسه به پایان رسیده -> نمایش صفحه نتیجه
  if (activeSession.phase === 'completed') {
    const completedDeckId = activeSession.deckId;
    return (
      <StudyResultView
        session={activeSession}
        deckName={currentDeck ? currentDeck.name : 'مجموعه'}
        onChooseAnotherDeck={clearSession}
        onBackToDecks={() => {
          clearSession();
          navigate('/');
        }}
        onOpenDeck={() => {
          clearSession();
          navigate(`/decks/${completedDeckId}`);
        }}
      />
    );
  }

  // محافظت در برابر نبودن کارت فعلی
  if (!currentCard) {
    return (
      <div className="empty-state">
        <h2 className="empty-state-title">کارت فعلی در دسترس نیست</h2>
        <p className="empty-state-text">
          ممکن است این کارت حذف شده باشد. می‌توانید جلسه را ببندید و جلسه جدیدی آغاز کنید.
        </p>
        <button type="button" className="btn btn-primary" onClick={clearSession}>
          بستن جلسه
        </button>
      </div>
    );
  }

  // آمار زنده جلسه از روی رکوردهای ثبت‌شده
  let correctCount = 0;
  let wrongCount = 0;
  for (const record of activeSession.records) {
    if (record.result === 'correct') {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
  }

  const totalCards = activeSession.cardIds.length;
  const currentNumber = Math.min(activeSession.currentIndex + 1, totalCards);

  return (
    <div className="study-container">
      {/* نوار اطلاعات جلسه و آمار زنده */}
      <div className="panel stack-sm">
        <div className="row-between">
          <div className="row" style={{ gap: 'var(--space-2)' }}>
            <strong>{currentDeck ? currentDeck.name : 'جلسه مطالعه'}</strong>
            <span
              className={`badge ${
                activeSession.mode === 'timed' ? 'badge-warning' : 'badge-neutral'
              }`}
            >
              {activeSession.mode === 'timed' ? 'زمان‌دار (۱۵ ثانیه)' : 'حالت عادی'}
            </span>
          </div>

          <button
            type="button"
            className="btn btn-ghost-danger btn-sm"
            onClick={() => setConfirmEndOpen(true)}
          >
            پایان زودهنگام
          </button>
        </div>

        <div className="row-between">
          <span className="field-hint">
            کارت <strong>{currentNumber}</strong> از <strong>{totalCards}</strong>
          </span>
          <div className="row" style={{ gap: 'var(--space-2)' }}>
            <span className="badge badge-success">درست: {correctCount}</span>
            <span className="badge badge-danger">غلط: {wrongCount}</span>
          </div>
        </div>

        {activeSession.mode === 'timed' && (
          <StudyTimer
            key={`${activeSession.id}-${currentCard.id}`}
            durationMs={15_000}
            warningThresholdMs={5_000}
            onExpire={handleTimeout}
          />
        )}
      </div>

      {/* کارت اصلی با تمرکز کامل روی سوال و پاسخ */}
      <article className="study-card">
        <div className="stack">
          <div className="row" style={{ gap: 'var(--space-2)' }}>
            <span className="badge badge-primary">جعبه {currentCard.box}</span>
            {currentCard.cloze && (
              <span className="badge badge-neutral">جای خالی</span>
            )}
          </div>

          <p className="study-question">{currentCard.question}</p>

          {activeSession.phase === 'answer' && (
            <div className="study-answer-box">
              <div className="study-answer-label">پاسخ</div>
              <p className="study-answer-text">{currentCard.answer}</p>
            </div>
          )}
        </div>

        <div>
          {activeSession.phase === 'question' ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={revealAnswer}
            >
              نمایش پاسخ
            </button>
          ) : (
            <div className="row">
              <button
                type="button"
                className="btn btn-success"
                style={{ flex: '1 1 160px' }}
                onClick={() => handleManualAnswer('correct')}
              >
                بلد بودم
              </button>
              <button
                type="button"
                className="btn btn-danger"
                style={{ flex: '1 1 160px' }}
                onClick={() => handleManualAnswer('wrong')}
              >
                بلد نبودم
              </button>
            </div>
          )}
        </div>
      </article>

      {/* کنترل‌های امتیازی Undo / Redo */}
      <div className="row-between">
        <div className="row" style={{ gap: 'var(--space-2)' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!canUndo}
            onClick={undoLastAnswer}
          >
            بازگردانی (Undo)
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!canRedo}
            onClick={redoLastAnswer}
          >
            اعمال مجدد (Redo)
          </button>
        </div>

        <span className="field-hint">
          {activeSession.mode === 'timed'
            ? 'Undo/Redo در حالت زمان‌دار غیرفعال است.'
            : 'تاریخچه Undo/Redo با بارگذاری مجدد یا پایان جلسه پاک می‌شود.'}
        </span>
      </div>

      <ConfirmDialog
        open={confirmEndOpen}
        title="پایان زودهنگام جلسه"
        message="آیا می‌خواهید جلسه مطالعه را همین الان به پایان برسانید؟ کارت‌های پاسخ‌داده‌نشده بدون تغییر باقی خواهند ماند."
        confirmLabel="پایان جلسه"
        danger
        onConfirm={() => {
          setConfirmEndOpen(false);
          finishSessionEarly();
        }}
        onCancel={() => setConfirmEndOpen(false)}
      />
    </div>
  );
}