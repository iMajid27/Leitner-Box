import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useApp } from '../context/appContext';
import { formatDateTime, formatRelativeReviewTime } from '../domain/format';
import { getDeckStats } from '../domain/leitner';
import type { Deck, StudyMode } from '../types/models';

export function DecksPage() {
  const navigate = useNavigate();
  const {
    decks,
    cards,
    activeSession,
    settings,
    addDeck,
    renameDeck,
    deleteDeck,
    startSession,
  } = useApp();

  const [now, setNow] = useState<number>(() => Date.now());
  const [newDeckName, setNewDeckName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deckToDelete, setDeckToDelete] = useState<Deck | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // به‌روزرسانی دوره‌ای زمان فعلی برای نمایش دقیق تعداد کارت‌های سررسیدشده (به‌ویژه در حالت آزمایشی)
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 15_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const hasOngoingSession =
    activeSession !== null && activeSession.phase !== 'completed';

  const activeSessionDeck = hasOngoingSession
    ? decks.find((d) => d.id === activeSession.deckId) ?? null
    : null;

  const handleCreateDeck = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    const result = addDeck(newDeckName);
    if (!result.ok) {
      setCreateError(result.error);
      return;
    }
    setNewDeckName('');
  };

  const beginEdit = (deck: Deck) => {
    setEditingDeckId(deck.id);
    setEditingName(deck.name);
    setEditError(null);
  };

  const cancelEdit = () => {
    setEditingDeckId(null);
    setEditingName('');
    setEditError(null);
  };

  const handleSaveEdit = (event: FormEvent<HTMLFormElement>, deckId: string) => {
    event.preventDefault();
    setEditError(null);
    const result = renameDeck(deckId, editingName);
    if (!result.ok) {
      setEditError(result.error);
      return;
    }
    cancelEdit();
  };

  const handleStartStudy = (deckId: string, mode: StudyMode) => {
    setSessionNotice(null);
    const result = startSession(deckId, mode);
    if (!result.ok) {
      const nextTimeText =
        result.nextReviewAt != null
          ? ` نزدیک‌ترین مرور بعدی: ${formatRelativeReviewTime(result.nextReviewAt, now)} (${formatDateTime(result.nextReviewAt)}).`
          : '';
      setSessionNotice(`${result.error}${nextTimeText}`);
      return;
    }
    navigate('/study');
  };

  const handleConfirmDelete = () => {
    if (!deckToDelete) {
      return;
    }
    deleteDeck(deckToDelete.id);
    if (editingDeckId === deckToDelete.id) {
      cancelEdit();
    }
    setDeckToDelete(null);
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">مجموعه‌ها</h1>
          <p className="page-subtitle">
            مجموعه‌های فلش‌کارت خود را بسازید، ویرایش کنید و مرور روزانه را آغاز کنید.
          </p>
        </div>
      </div>

      {hasOngoingSession && (
        <div className="alert alert-info" role="status">
          <div>
            <strong>جلسه مطالعه نیمه‌تمام فعال است</strong>
            <div className="field-hint" style={{ color: 'inherit' }}>
              مجموعه: {activeSessionDeck ? activeSessionDeck.name : 'نامشخص'} — حالت:{' '}
              {activeSession.mode === 'timed' ? 'زمان‌دار (۱۵ ثانیه)' : 'عادی'} (
              {activeSession.records.length} از {activeSession.cardIds.length} کارت پاسخ داده شده)
            </div>
          </div>
          <Link to="/study" className="btn btn-primary btn-sm">
            ادامه جلسه
          </Link>
        </div>
      )}

      {sessionNotice && (
        <div className="alert alert-warning" role="alert">
          <span>{sessionNotice}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSessionNotice(null)}
          >
            بستن
          </button>
        </div>
      )}

      <section className="panel" aria-label="ساخت مجموعه جدید">
        <form onSubmit={handleCreateDeck} className="stack-sm">
          <label htmlFor="new-deck-name" className="field-label">
            افزودن مجموعه جدید
          </label>
          <div className="row">
            <input
              id="new-deck-name"
              type="text"
              className="input"
              style={{ flex: '1 1 240px' }}
              placeholder="مثلاً: لغات انگلیسی، شبکه‌های کامپیوتری..."
              value={newDeckName}
              onChange={(event) => {
                setNewDeckName(event.target.value);
                if (createError) {
                  setCreateError(null);
                }
              }}
            />
            <button type="submit" className="btn btn-primary">
              ایجاد مجموعه
            </button>
          </div>
          {createError && (
            <div className="alert alert-error" role="alert">
              <span>{createError}</span>
            </div>
          )}
        </form>
      </section>

      {decks.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">هنوز هیچ مجموعه‌ای نساخته‌اید</h2>
          <p className="empty-state-text">
            از فرم بالا اولین مجموعه خود را بسازید تا بتوانید فلش‌کارت‌های عادی یا جای خالی اضافه کنید.
          </p>
        </div>
      ) : (
        <section className="grid-cards" aria-label="فهرست مجموعه‌ها">
          {decks.map((deck) => {
            const stats = getDeckStats(cards, deck.id, now);
            const isEditing = editingDeckId === deck.id;
            const isThisDeckInSession =
              hasOngoingSession && activeSession.deckId === deck.id;

            return (
              <article key={deck.id} className="panel stack">
                {isEditing ? (
                  <form
                    onSubmit={(event) => handleSaveEdit(event, deck.id)}
                    className="stack-sm"
                  >
                    <label
                      htmlFor={`edit-deck-${deck.id}`}
                      className="field-label"
                    >
                      ویرایش نام مجموعه
                    </label>
                    <input
                      id={`edit-deck-${deck.id}`}
                      type="text"
                      className="input"
                      value={editingName}
                      onChange={(event) => {
                        setEditingName(event.target.value);
                        if (editError) {
                          setEditError(null);
                        }
                      }}
                      autoFocus
                    />
                    {editError && (
                      <span
                        className="field-hint"
                        style={{ color: 'var(--color-danger)' }}
                      >
                        {editError}
                      </span>
                    )}
                    <div className="row">
                      <button type="submit" className="btn btn-primary btn-sm">
                        ذخیره
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={cancelEdit}
                      >
                        انصراف
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="row-between">
                    <Link
                      to={`/decks/${deck.id}`}
                      style={{ fontSize: 'var(--text-lg)', fontWeight: 700 }}
                    >
                      {deck.name}
                    </Link>
                    <div className="row" style={{ gap: 'var(--space-1)' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => beginEdit(deck)}
                      >
                        ویرایش
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost-danger btn-sm"
                        onClick={() => setDeckToDelete(deck)}
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                )}

                <div className="row">
                  <span className="badge badge-neutral">
                    کل کارت‌ها: {stats.totalCards}
                  </span>
                  <span
                    className={`badge ${
                      stats.dueCards > 0 ? 'badge-primary' : 'badge-success'
                    }`}
                  >
                    آماده مرور: {stats.dueCards}
                  </span>
                </div>

                {stats.dueCards === 0 && stats.totalCards > 0 && stats.nextReviewAt !== null && (
                  <p className="field-hint" style={{ margin: 0 }}>
                    نزدیک‌ترین مرور بعدی: {formatRelativeReviewTime(stats.nextReviewAt, now)} (
                    {formatDateTime(stats.nextReviewAt)})
                  </p>
                )}

                <div className="row" style={{ marginTop: 'auto' }}>
                  <Link
                    to={`/decks/${deck.id}`}
                    className="btn btn-secondary btn-sm"
                  >
                    مدیریت کارت‌ها
                  </Link>

                  {isThisDeckInSession ? (
                    <Link to="/study" className="btn btn-primary btn-sm">
                      ادامه جلسه
                    </Link>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={stats.dueCards === 0 || hasOngoingSession}
                        onClick={() =>
                          handleStartStudy(deck.id, settings.defaultStudyMode)
                        }
                        title={
                          hasOngoingSession
                            ? 'ابتدا جلسه فعال دیگر را به پایان برسانید'
                            : stats.dueCards === 0
                              ? 'کارت سررسیدشده‌ای وجود ندارد'
                              : undefined
                        }
                      >
                        شروع مطالعه (
                        {settings.defaultStudyMode === 'timed' ? 'زمان‌دار' : 'عادی'})
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={stats.dueCards === 0 || hasOngoingSession}
                        onClick={() =>
                          handleStartStudy(
                            deck.id,
                            settings.defaultStudyMode === 'timed' ? 'normal' : 'timed'
                          )
                        }
                      >
                        {settings.defaultStudyMode === 'timed'
                          ? 'مطالعه عادی'
                          : 'حالت زمان‌دار'}
                      </button>
                    </>
                  )}

                  {stats.totalCards > 0 && (
                    <Link
                      to={`/decks/${deck.id}/exam`}
                      className="btn btn-secondary btn-sm"
                    >
                      آزمون نوشتاری
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      <ConfirmDialog
        open={deckToDelete !== null}
        title="حذف مجموعه"
        message={
          deckToDelete
            ? `آیا از حذف مجموعه «${deckToDelete.name}» مطمئن هستید؟ تمامی فلش‌کارت‌ها و جلسه نیمه‌تمام مرتبط با این مجموعه نیز به‌طور کامل حذف خواهند شد.`
            : ''
        }
        confirmLabel="بله، حذف شود"
        danger
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeckToDelete(null)}
      />
    </div>
  );
}