import { useCallback, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  createClozeCardsFromTemplate,
  updateClozeCardsFromTemplate,
} from '../domain/cloze';
import { createBasicCard, createDeck } from '../domain/leitner';
import {
  finishSessionEarly as finishSessionEarlyDomain,
  reconcileSessionAfterCardDeletion,
  redoSessionAnswer,
  revealSessionAnswer,
  startStudySession,
  submitSessionAnswer,
  undoSessionAnswer,
} from '../domain/session';
import {
  downloadJsonExport,
  loadAppData,
  saveAppData,
} from '../storage/localStorage';
import { parseAndValidateImportJson } from '../storage/validators';
import type {
  AnswerResult,
  AppData,
  AppSettings,
  StudyAnswerRecord,
  StudyMode,
} from '../types/models';
import { AppContext } from './appContext';
import type {
  ActionResult,
  AppContextValue,
  ImportJsonActionResult,
  StartSessionActionResult,
} from './appContext';

interface AppProviderProps {
  children: ReactNode;
}

interface InitialLoadState {
  data: AppData;
  warnings: string[];
  storageError: string | null;
}

function getInitialLoadState(): InitialLoadState {
  const loaded = loadAppData();
  const saveResult = saveAppData(loaded.data);
  return {
    data: loaded.data,
    warnings: loaded.warnings,
    storageError: saveResult.ok ? null : saveResult.error,
  };
}

export function AppProvider({ children }: AppProviderProps) {
  const [initialState] = useState<InitialLoadState>(getInitialLoadState);
  const [data, setData] = useState<AppData>(initialState.data);
  const [storageWarnings, setStorageWarnings] = useState<string[]>(
    initialState.warnings
  );
  const [storageError, setStorageError] = useState<string | null>(
    initialState.storageError
  );

  // پشته‌های Undo و Redo عمداً فقط در حافظه React نگه داشته می‌شوند
  // تا با Reload صفحه یا پایان جلسه به‌طور خودکار پاک شوند.
  const [undoStack, setUndoStack] = useState<StudyAnswerRecord[]>([]);
  const [redoStack, setRedoStack] = useState<StudyAnswerRecord[]>([]);

  // ارجاع همگام به آخرین state برای محافظت در برابر دو کلیک متوالی پیش از re-render
  const dataRef = useRef<AppData>(initialState.data);
  const undoRef = useRef<StudyAnswerRecord[]>([]);
  const redoRef = useRef<StudyAnswerRecord[]>([]);

  const commitData = useCallback((nextData: AppData): void => {
    dataRef.current = nextData;
    setData(nextData);
    const result = saveAppData(nextData);
    setStorageError(result.ok ? null : result.error);
  }, []);

  const commitStacks = useCallback(
    (
      nextUndo: StudyAnswerRecord[],
      nextRedo: StudyAnswerRecord[]
    ): void => {
      undoRef.current = nextUndo;
      redoRef.current = nextRedo;
      setUndoStack(nextUndo);
      setRedoStack(nextRedo);
    },
    []
  );

  const addDeck = useCallback(
    (rawName: string): ActionResult => {
      const trimmed = rawName.trim();
      if (trimmed.length === 0) {
        return { ok: false, error: 'نام مجموعه نمی‌تواند خالی باشد.' };
      }

      const current = dataRef.current;
      const exists = current.decks.some(
        (deck) => deck.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (exists) {
        return { ok: false, error: 'مجموعه‌ای با این نام از قبل وجود دارد.' };
      }

      const newDeck = createDeck(trimmed);
      commitData({
        ...current,
        decks: [newDeck, ...current.decks],
      });

      return { ok: true };
    },
    [commitData]
  );

  const renameDeck = useCallback(
    (deckId: string, rawNewName: string): ActionResult => {
      const trimmed = rawNewName.trim();
      if (trimmed.length === 0) {
        return { ok: false, error: 'نام مجموعه نمی‌تواند خالی باشد.' };
      }

      const current = dataRef.current;
      const duplicate = current.decks.some(
        (deck) =>
          deck.id !== deckId &&
          deck.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicate) {
        return { ok: false, error: 'مجموعه دیگری با این نام وجود دارد.' };
      }

      commitData({
        ...current,
        decks: current.decks.map((deck) =>
          deck.id === deckId ? { ...deck, name: trimmed } : deck
        ),
      });

      return { ok: true };
    },
    [commitData]
  );

  const deleteDeck = useCallback(
    (deckId: string): void => {
      const current = dataRef.current;
      const isSessionOfDeck = current.activeSession?.deckId === deckId;

      commitData({
        ...current,
        decks: current.decks.filter((deck) => deck.id !== deckId),
        cards: current.cards.filter((card) => card.deckId !== deckId),
        activeSession:
          current.activeSession?.deckId === deckId
            ? null
            : current.activeSession,
      });

      if (isSessionOfDeck) {
        commitStacks([], []);
      }
    },
    [commitData, commitStacks]
  );

  const addBasicCard = useCallback(
    (deckId: string, question: string, answer: string): ActionResult => {
      if (question.trim().length === 0 || answer.trim().length === 0) {
        return { ok: false, error: 'سوال و پاسخ کارت نمی‌توانند خالی باشند.' };
      }

      const current = dataRef.current;
      const newCard = createBasicCard(deckId, question, answer);
      commitData({
        ...current,
        cards: [newCard, ...current.cards],
      });

      return { ok: true };
    },
    [commitData]
  );

  const updateBasicCard = useCallback(
    (cardId: string, question: string, answer: string): ActionResult => {
      const trimmedQuestion = question.trim();
      const trimmedAnswer = answer.trim();
      if (trimmedQuestion.length === 0 || trimmedAnswer.length === 0) {
        return { ok: false, error: 'سوال و پاسخ کارت نمی‌توانند خالی باشند.' };
      }

      const current = dataRef.current;
      commitData({
        ...current,
        cards: current.cards.map((card) =>
          card.id === cardId
            ? { ...card, question: trimmedQuestion, answer: trimmedAnswer }
            : card
        ),
      });

      return { ok: true };
    },
    [commitData]
  );

  const deleteCard = useCallback(
    (cardId: string): void => {
      const current = dataRef.current;
      const deletedSet = new Set([cardId]);
      const reconciled = reconcileSessionAfterCardDeletion(
        current.activeSession,
        deletedSet
      );

      commitData({
        ...current,
        cards: current.cards.filter((card) => card.id !== cardId),
        activeSession: reconciled.session,
      });

      if (reconciled.touched) {
        commitStacks([], []);
      }
    },
    [commitData, commitStacks]
  );

  const addClozeCards = useCallback(
    (deckId: string, template: string): ActionResult => {
      const created = createClozeCardsFromTemplate(deckId, template);
      if (!created.ok) {
        return { ok: false, error: created.error };
      }

      const current = dataRef.current;
      commitData({
        ...current,
        cards: [...created.cards, ...current.cards],
      });

      return { ok: true };
    },
    [commitData]
  );

  const updateClozeGroup = useCallback(
    (deckId: string, groupId: string, template: string): ActionResult => {
      const current = dataRef.current;
      const existingGroupCards = current.cards.filter(
        (card) => card.cloze?.groupId === groupId
      );

      const updated = updateClozeCardsFromTemplate(
        existingGroupCards,
        deckId,
        groupId,
        template
      );

      if (!updated.ok) {
        return { ok: false, error: updated.error };
      }

      const removedSet = new Set(updated.removedCardIds);
      const reconciled = reconcileSessionAfterCardDeletion(
        current.activeSession,
        removedSet
      );

      const otherCards = current.cards.filter(
        (card) => card.cloze?.groupId !== groupId
      );
      commitData({
        ...current,
        cards: [...updated.cards, ...otherCards],
        activeSession: reconciled.session,
      });

      if (reconciled.touched) {
        commitStacks([], []);
      }

      return { ok: true };
    },
    [commitData, commitStacks]
  );

  const deleteClozeGroup = useCallback(
    (groupId: string): void => {
      const current = dataRef.current;
      const removedSet = new Set(
        current.cards
          .filter((card) => card.cloze?.groupId === groupId)
          .map((card) => card.id)
      );
      const reconciled = reconcileSessionAfterCardDeletion(
        current.activeSession,
        removedSet
      );

      commitData({
        ...current,
        cards: current.cards.filter((card) => card.cloze?.groupId !== groupId),
        activeSession: reconciled.session,
      });

      if (reconciled.touched) {
        commitStacks([], []);
      }
    },
    [commitData, commitStacks]
  );

  const startSession = useCallback(
    (deckId: string, mode?: StudyMode): StartSessionActionResult => {
      const current = dataRef.current;

      // در هر زمان فقط یک جلسه نیمه‌تمام مجاز است
      if (current.activeSession && current.activeSession.phase !== 'completed') {
        return {
          ok: false,
          error:
            'یک جلسه مطالعه نیمه‌تمام فعال دارید. ابتدا آن را ادامه دهید یا پایان دهید.',
        };
      }

      const selectedMode = mode ?? current.settings.defaultStudyMode;
      const result = startStudySession(deckId, current.cards, selectedMode);

      if (!result.ok) {
        return {
          ok: false,
          error: result.error,
          nextReviewAt: result.nextReviewAt,
        };
      }

      commitStacks([], []);
      commitData({
        ...current,
        activeSession: result.session,
      });

      return { ok: true };
    },
    [commitData, commitStacks]
  );

  const revealAnswer = useCallback((): void => {
    const current = dataRef.current;
    if (!current.activeSession) {
      return;
    }
    const nextSession = revealSessionAnswer(current.activeSession);
    if (nextSession === current.activeSession) {
      return;
    }
    commitData({ ...current, activeSession: nextSession });
  }, [commitData]);

  const answerCurrentCard = useCallback(
    (
      expectedCardId: string,
      result: AnswerResult,
      timedOut: boolean = false
    ): ActionResult => {
      const current = dataRef.current;
      if (!current.activeSession) {
        return { ok: false, error: 'جلسه فعالی وجود ندارد.' };
      }

      const submitted = submitSessionAnswer({
        session: current.activeSession,
        cards: current.cards,
        expectedCardId,
        result,
        intervalUnit: current.settings.intervalUnit,
        timedOut,
      });

      if (!submitted.ok) {
        return { ok: false, error: submitted.error };
      }

      commitData({
        ...current,
        cards: submitted.cards,
        activeSession: submitted.session,
      });

      // مدیریت تاریخچه Undo/Redo:
      // فقط در جلسه عادی، و در صورت پایان جلسه تاریخچه پاک می‌شود.
      // ثبت پاسخ جدید همیشه Redo قبلی را از بین می‌برد.
      if (submitted.session.mode === 'normal' && !submitted.sessionEnded) {
        commitStacks([...undoRef.current, submitted.record], []);
      } else {
        commitStacks([], []);
      }

      return { ok: true };
    },
    [commitData, commitStacks]
  );

  const finishSessionEarly = useCallback((): void => {
    const current = dataRef.current;
    if (!current.activeSession) {
      return;
    }
    commitData({
      ...current,
      activeSession: finishSessionEarlyDomain(current.activeSession),
    });
    commitStacks([], []);
  }, [commitData, commitStacks]);

  const clearSession = useCallback((): void => {
    const current = dataRef.current;
    commitData({
      ...current,
      activeSession: null,
    });
    commitStacks([], []);
  }, [commitData, commitStacks]);

  const undoLastAnswer = useCallback((): void => {
    const current = dataRef.current;
    if (!current.activeSession) {
      return;
    }

    const res = undoSessionAnswer(
      current.activeSession,
      current.cards,
      undoRef.current,
      redoRef.current
    );

    if (!res.changed) {
      return;
    }

    commitData({
      ...current,
      cards: res.cards,
      activeSession: res.session,
    });
    commitStacks(res.undoStack, res.redoStack);
  }, [commitData, commitStacks]);

  const redoLastAnswer = useCallback((): void => {
    const current = dataRef.current;
    if (!current.activeSession) {
      return;
    }

    const res = redoSessionAnswer(
      current.activeSession,
      current.cards,
      undoRef.current,
      redoRef.current
    );

    if (!res.changed) {
      return;
    }

    commitData({
      ...current,
      cards: res.cards,
      activeSession: res.session,
    });
    commitStacks(res.undoStack, res.redoStack);
  }, [commitData, commitStacks]);

  const updateSettings = useCallback(
    (partial: Partial<AppSettings>): void => {
      const current = dataRef.current;
      commitData({
        ...current,
        settings: {
          ...current.settings,
          ...partial,
        },
      });
    },
    [commitData]
  );

  const importJsonText = useCallback(
    (rawText: string): ImportJsonActionResult => {
      const validated = parseAndValidateImportJson(rawText);
      if (!validated.ok) {
        return { ok: false, error: validated.error };
      }

      const current = dataRef.current;
      commitStacks([], []);
      commitData({
        ...current,
        decks: validated.decks,
        cards: validated.cards,
        activeSession: null,
      });

      return {
        ok: true,
        decksCount: validated.decks.length,
        cardsCount: validated.cards.length,
      };
    },
    [commitData, commitStacks]
  );

  const exportJson = useCallback((): void => {
    downloadJsonExport(dataRef.current.decks, dataRef.current.cards);
  }, []);

  const dismissWarnings = useCallback((): void => {
    setStorageWarnings([]);
  }, []);

  const canUndo =
    data.activeSession !== null &&
    data.activeSession.mode === 'normal' &&
    data.activeSession.phase !== 'completed' &&
    undoStack.length > 0;

  const canRedo =
    data.activeSession !== null &&
    data.activeSession.mode === 'normal' &&
    data.activeSession.phase !== 'completed' &&
    redoStack.length > 0;

  const value = useMemo<AppContextValue>(
    () => ({
      decks: data.decks,
      cards: data.cards,
      activeSession: data.activeSession,
      settings: data.settings,
      storageWarnings,
      storageError,
      canUndo,
      canRedo,
      addDeck,
      renameDeck,
      deleteDeck,
      addBasicCard,
      updateBasicCard,
      deleteCard,
      addClozeCards,
      updateClozeGroup,
      deleteClozeGroup,
      startSession,
      revealAnswer,
      answerCurrentCard,
      finishSessionEarly,
      clearSession,
      undoLastAnswer,
      redoLastAnswer,
      updateSettings,
      importJsonText,
      exportJson,
      dismissWarnings,
    }),
    [
      data.decks,
      data.cards,
      data.activeSession,
      data.settings,
      storageWarnings,
      storageError,
      canUndo,
      canRedo,
      addDeck,
      renameDeck,
      deleteDeck,
      addBasicCard,
      updateBasicCard,
      deleteCard,
      addClozeCards,
      updateClozeGroup,
      deleteClozeGroup,
      startSession,
      revealAnswer,
      answerCurrentCard,
      finishSessionEarly,
      clearSession,
      undoLastAnswer,
      redoLastAnswer,
      updateSettings,
      importJsonText,
      exportJson,
      dismissWarnings,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}