import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useApp } from '../context/appContext';
import { buildClozeQuestion, parseClozeTemplate } from '../domain/cloze';
import { formatDateTime, formatRelativeReviewTime } from '../domain/format';
import { getDeckStats, isCardDue } from '../domain/leitner';
import type { Flashcard, StudyMode } from '../types/models';

type CreationTab = 'basic' | 'cloze';

type DeleteTarget =
  | { kind: 'card'; card: Flashcard }
  | { kind: 'clozeGroup'; groupId: string; count: number }
  | null;

export function DeckDetailPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate = useNavigate();

  const {
    decks,
    cards,
    activeSession,
    settings,
    addBasicCard,
    updateBasicCard,
    deleteCard,
    addClozeCards,
    updateClozeGroup,
    deleteClozeGroup,
    startSession,
  } = useApp();

  const [now, setNow] = useState<number>(() => Date.now());
  const [creationTab, setCreationTab] = useState<CreationTab>('basic');

  // وضعیت فرم ساخت کارت عادی
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [basicError, setBasicError] = useState<string | null>(null);

  // وضعیت فرم ساخت کارت جای خالی (Cloze)
  const [clozeTemplate, setClozeTemplate] = useState('');
  const [clozeError, setClozeError] = useState<string | null>(null);

  // وضعیت ویرایش کارت عادی
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editQuestion, setEditQuestion] = useState('');
  const [editAnswer, setEditAnswer] = useState('');
  const [editBasicError, setEditBasicError] = useState<string | null>(null);

  // وضعیت ویرایش گروه کارت جای خالی (حفظ جعبه و زمان مرور بقیه کارت‌ها)
  const [editingClozeGroupId, setEditingClozeGroupId] = useState<string | null>(null);
  const [editClozeTemplate, setEditClozeTemplate] = useState('');
  const [editClozeError, setEditClozeError] = useState<string | null>(null);

  // مودال حذف و پیام جلسه
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 15_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const deck = useMemo(
    () => decks.find((item) => item.id === deckId) ?? null,
    [decks, deckId]
  );

  const deckCards = useMemo(
    () =>
      deck
        ? cards
            .filter((card) => card.deckId === deck.id)
            .sort((a, b) => b.createdAt - a.createdAt)
        : [],
    [cards, deck]
  );

  const clozeGroupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const card of deckCards) {
      if (card.cloze) {
        counts.set(
          card.cloze.groupId,
          (counts.get(card.cloze.groupId) ?? 0) + 1
        );
      }
    }
    return counts;
  }, [deckCards]);

  // پیش‌نمایش زنده کارت‌های جای خالی هنگام تایپ
  const clozePreview = useMemo(() => {
    if (clozeTemplate.trim().length === 0) {
      return null;
    }
    return parseClozeTemplate(clozeTemplate);
  }, [clozeTemplate]);

  const editClozePreview = useMemo(() => {
    if (!editingClozeGroupId || editClozeTemplate.trim().length === 0) {
      return null;
    }
    return parseClozeTemplate(editClozeTemplate);
  }, [editingClozeGroupId, editClozeTemplate]);

  if (!deck) {
    return (
      <div className="empty-state">
        <h1 className="empty-state-title">مجموعه مورد نظر پیدا نشد</h1>
        <p className="empty-state-text">
          ممکن است این مجموعه حذف شده باشد یا آدرس صفحه نامعتبر باشد.
        </p>
        <Link to="/" className="btn btn-primary">
          بازگشت به مجموعه‌ها
        </Link>
      </div>
    );
  }

  const stats = getDeckStats(cards, deck.id, now);
  const hasOngoingSession =
    activeSession !== null && activeSession.phase !== 'completed';
  const isThisDeckInSession =
    hasOngoingSession && activeSession.deckId === deck.id;

  const handleAddBasic = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBasicError(null);
    const result = addBasicCard(deck.id, question, answer);
    if (!result.ok) {
      setBasicError(result.error);
      return;
    }
    setQuestion('');
    setAnswer('');
  };

  const handleAddCloze = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClozeError(null);
    const result = addClozeCards(deck.id, clozeTemplate);
    if (!result.ok) {
      setClozeError(result.error);
      return;
    }
    setClozeTemplate('');
  };

  const startEditingBasic = (card: Flashcard) => {
    setEditingClozeGroupId(null);
    setEditClozeError(null);
    setEditingCardId(card.id);
    setEditQuestion(card.question);
    setEditAnswer(card.answer);
    setEditBasicError(null);
  };

  const handleSaveBasicEdit = (
    event: FormEvent<HTMLFormElement>,
    cardId: string
  ) => {
    event.preventDefault();
    setEditBasicError(null);
    const result = updateBasicCard(cardId, editQuestion, editAnswer);
    if (!result.ok) {
      setEditBasicError(result.error);
      return;
    }
    setEditingCardId(null);
  };

  const startEditingCloze = (card: Flashcard) => {
    if (!card.cloze) {
      return;
    }
    setEditingCardId(null);
    setEditBasicError(null);
    setEditingClozeGroupId(card.cloze.groupId);
    setEditClozeTemplate(card.cloze.template);
    setEditClozeError(null);
  };

  const handleSaveClozeEdit = (
    event: FormEvent<HTMLFormElement>,
    groupId: string
  ) => {
    event.preventDefault();
    setEditClozeError(null);
    const result = updateClozeGroup(deck.id, groupId, editClozeTemplate);
    if (!result.ok) {
      setEditClozeError(result.error);
      return;
    }
    setEditingClozeGroupId(null);
  };

  const handleStartStudy = (mode: StudyMode) => {
    setSessionNotice(null);
    const result = startSession(deck.id, mode);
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
    if (!deleteTarget) {
      return;
    }
    if (deleteTarget.kind === 'card') {
      deleteCard(deleteTarget.card.id);
      if (editingCardId === deleteTarget.card.id) {
        setEditingCardId(null);
      }
    } else {
      deleteClozeGroup(deleteTarget.groupId);
      if (editingClozeGroupId === deleteTarget.groupId) {
        setEditingClozeGroupId(null);
      }
    }
    setDeleteTarget(null);
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="row" style={{ marginBottom: 'var(--space-2)' }}>
            <Link to="/" className="btn btn-secondary btn-sm">
              ← بازگشت به مجموعه‌ها
            </Link>
            <span className="badge badge-neutral">کل کارت‌ها: {stats.totalCards}</span>
            <span
              className={`badge ${
                stats.dueCards > 0 ? 'badge-primary' : 'badge-success'
              }`}
            >
              آماده مرور: {stats.dueCards}
            </span>
          </div>
          <h1 className="page-title">{deck.name}</h1>
          {stats.dueCards === 0 && stats.totalCards > 0 && stats.nextReviewAt !== null && (
            <p className="page-subtitle">
              همه کارت‌ها مرور شده‌اند. نزدیک‌ترین مرور بعدی:{' '}
              {formatRelativeReviewTime(stats.nextReviewAt, now)} (
              {formatDateTime(stats.nextReviewAt)})
            </p>
          )}
        </div>

        <div className="row">
          {isThisDeckInSession ? (
            <Link to="/study" className="btn btn-primary">
              ادامه جلسه فعال
            </Link>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={stats.dueCards === 0 || hasOngoingSession}
                onClick={() => handleStartStudy(settings.defaultStudyMode)}
              >
                شروع مطالعه (
                {settings.defaultStudyMode === 'timed' ? 'زمان‌دار' : 'عادی'})
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={stats.dueCards === 0 || hasOngoingSession}
                onClick={() =>
                  handleStartStudy(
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
            <Link to={`/decks/${deck.id}/exam`} className="btn btn-secondary">
              آزمون نوشتاری
            </Link>
          )}
        </div>
      </div>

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

      {/* فرم افزودن کارت جدید (عادی یا جای خالی) */}
      <section className="panel stack">
        <div className="row-between">
          <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
            افزودن فلش‌کارت جدید
          </h2>
          <div className="tabs" role="tablist" aria-label="نوع کارت">
            <button
              type="button"
              role="tab"
              aria-selected={creationTab === 'basic'}
              className={`tab-btn ${creationTab === 'basic' ? 'tab-btn-active' : ''}`}
              onClick={() => setCreationTab('basic')}
            >
              کارت عادی
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={creationTab === 'cloze'}
              className={`tab-btn ${creationTab === 'cloze' ? 'tab-btn-active' : ''}`}
              onClick={() => setCreationTab('cloze')}
            >
              کارت جای خالی (Cloze)
            </button>
          </div>
        </div>

        {creationTab === 'basic' ? (
          <form onSubmit={handleAddBasic} className="stack">
            <div className="field">
              <label htmlFor="card-question" className="field-label">
                سوال
              </label>
              <textarea
                id="card-question"
                className="textarea"
                placeholder="متن سوال را بنویسید..."
                value={question}
                onChange={(event) => {
                  setQuestion(event.target.value);
                  if (basicError) {
                    setBasicError(null);
                  }
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="card-answer" className="field-label">
                پاسخ
              </label>
              <textarea
                id="card-answer"
                className="textarea"
                placeholder="پاسخ درست را بنویسید..."
                value={answer}
                onChange={(event) => {
                  setAnswer(event.target.value);
                  if (basicError) {
                    setBasicError(null);
                  }
                }}
              />
            </div>

            {basicError && (
              <div className="alert alert-error" role="alert">
                <span>{basicError}</span>
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-primary">
                افزودن کارت به جعبه ۱
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleAddCloze} className="stack">
            <div className="field">
              <label htmlFor="cloze-template" className="field-label">
                متن جای خالی (عبارت‌های مخفی را داخل [[ ]] بگذارید)
              </label>
              <textarea
                id="cloze-template"
                className="textarea"
                placeholder="مثال: پایتخت ایران [[تهران]] است و واحد پول آن [[ریال]] است."
                value={clozeTemplate}
                onChange={(event) => {
                  setClozeTemplate(event.target.value);
                  if (clozeError) {
                    setClozeError(null);
                  }
                }}
              />
              <span className="field-hint">
                برای هر عبارت داخل [[ ]] یک فلش‌کارت جداگانه با جعبه و زمان مرور مستقل ساخته می‌شود.
              </span>
            </div>

            {clozePreview && (
              clozePreview.ok ? (
                <div className="alert alert-info">
                  <div style={{ width: '100%' }}>
                    <strong>
                      پیش‌نمایش ({clozePreview.blanks.length} کارت ساخته خواهد شد):
                    </strong>
                    <ul className="alert-list">
                      {clozePreview.blanks.map((blank, index) => (
                        <li key={blank.blankKey}>
                          {buildClozeQuestion(
                            clozePreview.template,
                            clozePreview.blanks,
                            index
                          )}{' '}
                          → <strong>{blank.text}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="alert alert-warning" role="status">
                  <span>{clozePreview.error}</span>
                </div>
              )
            )}

            {clozeError && (
              <div className="alert alert-error" role="alert">
                <span>{clozeError}</span>
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-primary">
                ساخت کارت‌های جای خالی
              </button>
            </div>
          </form>
        )}
      </section>

      {/* پنل ویرایش متن یک گروه جای خالی */}
      {editingClozeGroupId && (
        <section className="panel stack" style={{ borderColor: 'var(--color-primary)' }}>
          <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
            ویرایش متن کارت جای خالی
          </h2>
          <p className="field-hint" style={{ margin: 0 }}>
            با ویرایش متن، فقط جای خالی‌های تازه اضافه و موارد حذف‌شده پاک می‌شوند؛ جعبه و زمان مرور کارت‌های بدون تغییر دست‌نخورده می‌ماند.
          </p>
          <form
            onSubmit={(event) => handleSaveClozeEdit(event, editingClozeGroupId)}
            className="stack"
          >
            <textarea
              className="textarea"
              value={editClozeTemplate}
              onChange={(event) => {
                setEditClozeTemplate(event.target.value);
                if (editClozeError) {
                  setEditClozeError(null);
                }
              }}
              autoFocus
            />
            {editClozePreview && (
              editClozePreview.ok ? (
                <div className="alert alert-info">
                  <div style={{ width: '100%' }}>
                    <strong>
                      پیش‌نمایش ({editClozePreview.blanks.length} کارت در این گروه):
                    </strong>
                    <ul className="alert-list">
                      {editClozePreview.blanks.map((blank, index) => (
                        <li key={blank.blankKey}>
                          {buildClozeQuestion(
                            editClozePreview.template,
                            editClozePreview.blanks,
                            index
                          )}{' '}
                          → <strong>{blank.text}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="alert alert-warning" role="status">
                  <span>{editClozePreview.error}</span>
                </div>
              )
            )}
            {editClozeError && (
              <div className="alert alert-error" role="alert">
                <span>{editClozeError}</span>
              </div>
            )}
            <div className="row">
              <button type="submit" className="btn btn-primary">
                ذخیره تغییرات جای خالی
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setEditingClozeGroupId(null);
                  setEditClozeError(null);
                }}
              >
                انصراف
              </button>
            </div>
          </form>
        </section>
      )}

      {/* فهرست فلش‌کارت‌های مجموعه */}
      <section className="stack" aria-label="فهرست فلش‌کارت‌ها">
        <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
          فلش‌کارت‌های این مجموعه ({deckCards.length})
        </h2>

        {deckCards.length === 0 ? (
          <div className="empty-state">
            <h3 className="empty-state-title">این مجموعه هنوز کارتی ندارد</h3>
            <p className="empty-state-text">
              از فرم بالا اولین کارت عادی یا کارت جای خالی خود را اضافه کنید.
            </p>
          </div>
        ) : (
          deckCards.map((card) => {
            const due = isCardDue(card, now);
            const isEditingBasic = editingCardId === card.id;
            const clozeMeta = card.cloze;
            const groupSize = clozeMeta
              ? clozeGroupCounts.get(clozeMeta.groupId) ?? 1
              : 0;

            return (
              <article key={card.id} className="panel stack-sm">
                <div className="row-between">
                  <div className="row" style={{ gap: 'var(--space-2)' }}>
                    <span className="badge badge-primary">جعبه {card.box}</span>
                    <span
                      className={`badge ${due ? 'badge-warning' : 'badge-success'}`}
                    >
                      {due
                        ? 'آماده مرور'
                        : `مرور بعدی: ${formatRelativeReviewTime(card.nextReviewAt, now)}`}
                    </span>
                    {card.cloze && (
                      <span className="badge badge-neutral">جای خالی (Cloze)</span>
                    )}
                  </div>

                  {!isEditingBasic && (
                    <div className="row" style={{ gap: 'var(--space-1)' }}>
                      {clozeMeta ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => startEditingCloze(card)}
                          >
                            ویرایش متن جای خالی
                          </button>
                          {groupSize > 1 && (
                            <button
                              type="button"
                              className="btn btn-ghost-danger btn-sm"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'clozeGroup',
                                  groupId: clozeMeta.groupId,
                                  count: groupSize,
                                })
                              }
                            >
                              حذف کل گروه ({groupSize})
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => startEditingBasic(card)}
                        >
                          ویرایش
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost-danger btn-sm"
                        onClick={() => setDeleteTarget({ kind: 'card', card })}
                      >
                        حذف کارت
                      </button>
                    </div>
                  )}
                </div>

                {isEditingBasic ? (
                  <form
                    onSubmit={(event) => handleSaveBasicEdit(event, card.id)}
                    className="stack-sm"
                    style={{ marginTop: 'var(--space-2)' }}
                  >
                    <div className="field">
                      <label className="field-label">سوال</label>
                      <textarea
                        className="textarea"
                        value={editQuestion}
                        onChange={(event) => {
                          setEditQuestion(event.target.value);
                          if (editBasicError) {
                            setEditBasicError(null);
                          }
                        }}
                      />
                    </div>
                    <div className="field">
                      <label className="field-label">پاسخ</label>
                      <textarea
                        className="textarea"
                        value={editAnswer}
                        onChange={(event) => {
                          setEditAnswer(event.target.value);
                          if (editBasicError) {
                            setEditBasicError(null);
                          }
                        }}
                      />
                    </div>
                    {editBasicError && (
                      <div className="alert alert-error" role="alert">
                        <span>{editBasicError}</span>
                      </div>
                    )}
                    <div className="row">
                      <button type="submit" className="btn btn-primary btn-sm">
                        ذخیره تغییرات
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditingCardId(null)}
                      >
                        انصراف
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="stack-sm" style={{ marginTop: 'var(--space-1)' }}>
                    <div>
                      <span className="field-hint">سوال:</span>
                      <p style={{ margin: '0.15rem 0 0', whiteSpace: 'pre-wrap' }}>
                        <strong>{card.question}</strong>
                      </p>
                    </div>
                    <div>
                      <span className="field-hint">پاسخ:</span>
                      <p style={{ margin: '0.15rem 0 0', whiteSpace: 'pre-wrap' }}>
                        {card.answer}
                      </p>
                    </div>
                    <span className="field-hint">
                      زمان مرور بعدی: {formatDateTime(card.nextReviewAt)}
                    </span>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={
          deleteTarget?.kind === 'clozeGroup'
            ? 'حذف گروه کارت‌های جای خالی'
            : 'حذف فلش‌کارت'
        }
        message={
          deleteTarget?.kind === 'clozeGroup'
            ? `آیا از حذف هر ${deleteTarget.count} کارت این متن جای خالی مطمئن هستید؟`
            : 'آیا از حذف این فلش‌کارت مطمئن هستید؟'
        }
        confirmLabel="بله، حذف شود"
        danger
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}