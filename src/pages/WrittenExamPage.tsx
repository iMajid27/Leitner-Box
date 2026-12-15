import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../context/appContext';
import {
  calculateWrittenExamSummary,
  evaluateWrittenExamCard,
} from '../domain/exam';
import type { Deck, Flashcard, WrittenExamItem } from '../types/models';

type ExamStepPhase = 'input' | 'feedback' | 'summary';

export function WrittenExamPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const { decks, cards } = useApp();

  const deck = useMemo(
    () => decks.find((item) => item.id === deckId) ?? null,
    [decks, deckId]
  );

  if (!deck) {
    return (
      <div className="empty-state">
        <h1 className="empty-state-title">مجموعه مورد نظر پیدا نشد</h1>
        <p className="empty-state-text">
          مجموعه‌ای با این شناسه وجود ندارد یا حذف شده است.
        </p>
        <Link to="/" className="btn btn-primary">
          بازگشت به مجموعه‌ها
        </Link>
      </div>
    );
  }

  return <WrittenExamRunner key={deck.id} deck={deck} cards={cards} />;
}

interface WrittenExamRunnerProps {
  deck: Deck;
  cards: readonly Flashcard[];
}

function WrittenExamRunner({ deck, cards }: WrittenExamRunnerProps) {
  // اسنپ‌شات ثابت از کارت‌های مجموعه هنگام ورود به آزمون (هیچ تغییری روی کارت‌ها نمی‌دهد)
  const [examCardIds, setExamCardIds] = useState<string[]>(() =>
    cards.filter((card) => card.deckId === deck.id).map((card) => card.id)
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<ExamStepPhase>('input');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [items, setItems] = useState<WrittenExamItem[]>([]);

  const examCards = useMemo(() => {
    const byId = new Map(cards.map((card) => [card.id, card]));
    return examCardIds
      .map((id) => byId.get(id))
      .filter((card): card is NonNullable<typeof card> => card !== undefined);
  }, [cards, examCardIds]);

  const handleRestart = () => {
    setExamCardIds(
      cards.filter((card) => card.deckId === deck.id).map((card) => card.id)
    );
    setCurrentIndex(0);
    setPhase('input');
    setTypedAnswer('');
    setItems([]);
  };

  if (examCards.length === 0) {
    return (
      <div className="empty-state">
        <h1 className="empty-state-title">کارتی برای آزمون وجود ندارد</h1>
        <p className="empty-state-text">
          ابتدا چند فلش‌کارت به مجموعه «{deck.name}» اضافه کنید تا بتوانید آزمون نوشتاری برگزار کنید.
        </p>
        <Link to={`/decks/${deck.id}`} className="btn btn-primary">
          رفتن به مجموعه
        </Link>
      </div>
    );
  }

  // صفحه نتیجه نهایی آزمون نوشتاری
  if (phase === 'summary') {
    const summary = calculateWrittenExamSummary(items);

    return (
      <div className="study-container">
        <section className="panel stack">
          <div className="row-between">
            <div>
              <h1 className="page-title">نتیجه آزمون نوشتاری</h1>
              <p className="page-subtitle">
                مجموعه: {deck.name} — جلسه تمرینی مستقل (بدون تغییر در جعبه لایتنر کارت‌ها)
              </p>
            </div>
            <span
              className={`badge ${
                summary.accuracyPercent >= 70
                  ? 'badge-success'
                  : summary.accuracyPercent >= 40
                    ? 'badge-warning'
                    : 'badge-danger'
              }`}
            >
              دقت: {summary.accuracyPercent}٪
            </span>
          </div>

          <div className="stats-grid">
            <div className="stat-tile">
              <span className="stat-value">{summary.total}</span>
              <span className="stat-label">تعداد کل سوالات</span>
            </div>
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
          </div>

          {summary.mistakes.length === 0 ? (
            <div className="alert alert-success" role="status">
              <span>عالی! به همه سوالات این آزمون پاسخ درست دادید.</span>
            </div>
          ) : (
            <div className="stack-sm">
              <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
                فهرست اشتباهات ({summary.mistakes.length})
              </h2>
              {summary.mistakes.map((mistake, index) => (
                <article
                  key={`${mistake.cardId}-${index}`}
                  className="panel stack-sm"
                  style={{ borderColor: '#fecaca' }}
                >
                  <div>
                    <span className="field-hint">سوال:</span>
                    <p style={{ margin: '0.15rem 0 0', whiteSpace: 'pre-wrap' }}>
                      <strong>{mistake.question}</strong>
                    </p>
                  </div>
                  <div>
                    <span className="field-hint">پاسخ شما:</span>
                    <p
                      style={{
                        margin: '0.15rem 0 0',
                        color: 'var(--color-danger)',
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {mistake.userAnswer.trim().length > 0
                        ? mistake.userAnswer
                        : '«پاسخ داده نشده»'}
                    </p>
                  </div>
                  <div>
                    <span className="field-hint">جواب درست:</span>
                    <p
                      style={{
                        margin: '0.15rem 0 0',
                        color: 'var(--color-success)',
                        fontWeight: 600,
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {mistake.expectedAnswer}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleRestart}
            >
              شروع مجدد آزمون
            </button>
            <Link to={`/decks/${deck.id}`} className="btn btn-primary">
              بازگشت به مجموعه
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const currentCard = examCards[currentIndex];
  const latestItem = items[items.length - 1] ?? null;

  const handleSubmitAnswer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentCard || phase !== 'input') {
      return;
    }
    const evaluated = evaluateWrittenExamCard(currentCard, typedAnswer);
    setItems((prev) => [...prev, evaluated]);
    setPhase('feedback');
  };

  const handleNext = () => {
    if (currentIndex + 1 >= examCards.length) {
      setPhase('summary');
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setTypedAnswer('');
    setPhase('input');
  };

  return (
    <div className="study-container">
      <div className="panel stack-sm">
        <div className="row-between">
          <div>
            <strong>آزمون نوشتاری: {deck.name}</strong>
            <div className="field-hint">
              تمرین مستقل — جعبه و زمان مرور کارت‌ها تغییر نخواهد کرد.
            </div>
          </div>
          <Link to={`/decks/${deck.id}`} className="btn btn-secondary btn-sm">
            خروج از آزمون
          </Link>
        </div>

        <div className="row-between">
          <span className="field-hint">
            سوال <strong>{currentIndex + 1}</strong> از{' '}
            <strong>{examCards.length}</strong>
          </span>
          <span className="badge badge-neutral">جعبه فعلی کارت: {currentCard.box}</span>
        </div>
      </div>

      <article className="study-card">
        <div className="stack">
          <span className="field-hint">سوال</span>
          <p className="study-question">{currentCard.question}</p>

          {phase === 'input' ? (
            <form onSubmit={handleSubmitAnswer} className="stack">
              <div className="field">
                <label htmlFor="exam-answer-input" className="field-label">
                  پاسخ خود را تایپ کنید
                </label>
                <input
                  id="exam-answer-input"
                  type="text"
                  className="input"
                  placeholder="پاسخ را اینجا بنویسید (فاصله‌های ابتدا و انتها نادیده گرفته می‌شوند)..."
                  value={typedAnswer}
                  onChange={(event) => setTypedAnswer(event.target.value)}
                  autoFocus
                />
              </div>
              <button type="submit" className="btn btn-primary">
                بررسی پاسخ
              </button>
            </form>
          ) : (
            latestItem && (
              <div className="study-answer-box stack">
                <div
                  className={`alert ${
                    latestItem.isCorrect ? 'alert-success' : 'alert-error'
                  }`}
                  role="status"
                >
                  <strong>
                    {latestItem.isCorrect ? 'پاسخ شما درست بود!' : 'پاسخ شما نادرست بود.'}
                  </strong>
                </div>

                <div>
                  <span className="field-hint">پاسخ شما:</span>
                  <p style={{ margin: '0.15rem 0 0', whiteSpace: 'pre-wrap' }}>
                    {latestItem.userAnswer.trim().length > 0
                      ? latestItem.userAnswer
                      : '«پاسخ داده نشده»'}
                  </p>
                </div>

                <div>
                  <span className="field-hint">جواب درست:</span>
                  <p
                    style={{
                      margin: '0.15rem 0 0',
                      fontWeight: 700,
                      color: 'var(--color-success)',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {latestItem.expectedAnswer}
                  </p>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleNext}
                  autoFocus
                >
                  {currentIndex + 1 >= examCards.length
                    ? 'مشاهده نتیجه نهایی'
                    : 'سوال بعدی'}
                </button>
              </div>
            )
          )}
        </div>
      </article>
    </div>
  );
}