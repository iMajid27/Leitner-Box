import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/appContext';
import { filterFlashcards } from '../domain/filter';
import { formatDateTime, formatRelativeReviewTime } from '../domain/format';
import { isCardDue } from '../domain/leitner';
import type { ReviewStatusFilter } from '../types/models';

const STATUS_OPTIONS: readonly { value: ReviewStatusFilter; label: string }[] = [
  { value: 'all', label: 'همه کارت‌ها' },
  { value: 'due', label: 'سررسیدشده' },
  { value: 'upcoming', label: 'سررسیدنشده' },
];

export function AllCardsPage() {
  const { decks, cards } = useApp();

  const [now, setNow] = useState<number>(() => Date.now());
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<ReviewStatusFilter>('all');
  const [selectedDeckId, setSelectedDeckId] = useState<string>('');

  // به‌روزرسانی دوره‌ای ساعت برای دقیق ماندن فیلتر سررسیدشده/سررسیدنشده
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 15_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const deckNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const deck of decks) {
      map.set(deck.id, deck.name);
    }
    return map;
  }, [decks]);

  // نتیجه جست‌وجو و فیلتر همیشه از فهرست اصلی مشتق می‌شود و state اصلی دست‌نخورده می‌ماند
  const filteredCards = useMemo(() => {
    return filterFlashcards(
      cards,
      {
        query,
        status,
        deckId: selectedDeckId || undefined,
      },
      now
    );
  }, [cards, query, status, selectedDeckId, now]);

  const hasActiveFilter =
    query.trim().length > 0 || status !== 'all' || selectedDeckId !== '';

  const resetFilters = () => {
    setQuery('');
    setStatus('all');
    setSelectedDeckId('');
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">همه کارت‌ها</h1>
          <p className="page-subtitle">
            جست‌وجوی هم‌زمان در متن سوال و پاسخ و فیلتر بر اساس وضعیت مرور.
          </p>
        </div>
        <span className="badge badge-neutral">
          نمایش {filteredCards.length} از {cards.length} کارت
        </span>
      </div>

      {/* کنترل‌های جست‌وجو و فیلتر */}
      <section className="panel stack" aria-label="جست‌وجو و فیلتر کارت‌ها">
        <div className="row">
          <div className="field" style={{ flex: '2 1 260px' }}>
            <label htmlFor="cards-search" className="field-label">
              جست‌وجو در سوال یا پاسخ
            </label>
            <input
              id="cards-search"
              type="search"
              className="input"
              placeholder="عبارت فارسی یا انگلیسی را تایپ کنید (غیرحساس به حروف بزرگ و کوچک)..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          <div className="field" style={{ flex: '1 1 180px' }}>
            <label htmlFor="cards-deck-filter" className="field-label">
              فیلتر مجموعه
            </label>
            <select
              id="cards-deck-filter"
              className="select"
              value={selectedDeckId}
              onChange={(event) => setSelectedDeckId(event.target.value)}
            >
              <option value="">همه مجموعه‌ها</option>
              {decks.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="row-between">
          <div
            className="tabs"
            role="tablist"
            aria-label="فیلتر وضعیت مرور"
          >
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={status === option.value}
                className={`tab-btn ${
                  status === option.value ? 'tab-btn-active' : ''
                }`}
                onClick={() => setStatus(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={resetFilters}
            >
              پاک کردن فیلترها
            </button>
          )}
        </div>
      </section>

      {/* نتیجه لیست کارت‌ها */}
      {cards.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">هنوز هیچ فلش‌کارتی نساخته‌اید</h2>
          <p className="empty-state-text">
            برای شروع وارد بخش مجموعه‌ها شوید و اولین فلش‌کارت خود را ایجاد کنید.
          </p>
          <Link to="/" className="btn btn-primary">
            رفتن به مجموعه‌ها
          </Link>
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-state-title">کارتی با این شرایط پیدا نشد</h2>
          <p className="empty-state-text">
            عبارت جست‌وجو یا فیلتر وضعیت مرور را تغییر دهید تا کارت‌های دیگر نمایش داده شوند.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={resetFilters}
          >
            نمایش همه کارت‌ها
          </button>
        </div>
      ) : (
        <section className="stack" aria-label="نتایج جست‌وجو و فیلتر">
          {filteredCards.map((card) => {
            const due = isCardDue(card, now);
            const deckName = deckNameById.get(card.deckId) ?? 'مجموعه';

            return (
              <article key={card.id} className="panel stack-sm">
                <div className="row-between">
                  <div className="row" style={{ gap: 'var(--space-2)' }}>
                    <Link
                      to={`/decks/${card.deckId}`}
                      className="badge badge-neutral"
                    >
                      {deckName}
                    </Link>
                    <span className="badge badge-primary">جعبه {card.box}</span>
                    <span
                      className={`badge ${
                        due ? 'badge-warning' : 'badge-success'
                      }`}
                    >
                      {due
                        ? 'سررسیدشده (آماده مرور)'
                        : `سررسیدنشده — ${formatRelativeReviewTime(card.nextReviewAt, now)}`}
                    </span>
                    {card.cloze && (
                      <span className="badge badge-neutral">جای خالی</span>
                    )}
                  </div>

                  <Link
                    to={`/decks/${card.deckId}`}
                    className="btn btn-secondary btn-sm"
                  >
                    مشاهده در مجموعه
                  </Link>
                </div>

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
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}