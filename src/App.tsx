import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { DeckDetailPage } from './pages/DeckDetailPage';
import { DecksPage } from './pages/DecksPage';
import { StudyPage } from './pages/StudyPage';

function PageStub({ title }: { title: string }) {
  return (
    <section className="panel">
      <h1 className="page-title">{title}</h1>
      <p className="page-subtitle">در گام بعدی پیاده‌سازی می‌شود.</p>
    </section>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DecksPage />} />
        <Route path="/decks/:deckId" element={<DeckDetailPage />} />
        <Route path="/study" element={<StudyPage />} />
        <Route path="/cards" element={<PageStub title="همه کارت‌ها" />} />
        <Route path="/settings" element={<PageStub title="تنظیمات" />} />
        <Route
          path="/decks/:deckId/exam"
          element={<PageStub title="آزمون نوشتاری" />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}