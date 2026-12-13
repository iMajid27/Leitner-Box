import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AllCardsPage } from './pages/AllCardsPage';
import { DeckDetailPage } from './pages/DeckDetailPage';
import { DecksPage } from './pages/DecksPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudyPage } from './pages/StudyPage';
import { WrittenExamPage } from './pages/WrittenExamPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DecksPage />} />
        <Route path="/decks/:deckId" element={<DeckDetailPage />} />
        <Route path="/study" element={<StudyPage />} />
        <Route path="/cards" element={<AllCardsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/decks/:deckId/exam" element={<WrittenExamPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}