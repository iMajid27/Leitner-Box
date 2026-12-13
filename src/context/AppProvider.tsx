import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
}

function getInitialLoadState(): InitialLoadState {
  const loaded = loadAppData();
  return {
    data: loaded.data,
    warnings: loaded.warnings,
  };
}

export function AppProvider({ children }: AppProviderProps) {
  const [initialState] = useState<InitialLoadState>(getInitialLoadState);
  const [data, setData] = useState<AppData>(initialState.data);
  const [storageWarnings, setStorageWarnings] = useState<string[]>(
    initialState.warnings
  );
  const [storageError, setStorageError] = useState<string | null>(null);

  // پشته‌های Undo و Redo عمداً فقط در حافظه React نگه داشته می‌شوند
  // تا با Reload صفحه یا پایان جلسه به‌طور خودکار پاک شوند.
  const [undoStack, setUndoStack] = useState<StudyAnswerRecord[]>([]);
  const [redoStack, setRedoStack] = useState<StudyAnswerRecord[]>([]);

  // ارجاع همگام به آخرین state برای بررسی اعتبارسنجی‌های هم‌زمان بدون نیاز به اثر جانبی در updater
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;

  const undoRef = useRef<StudyAnswerRecord[]>(undoStack);
  undoRef.current = undoStack;

  const redoRef = useRef<StudyAnswerRecord[]>(redoStack);
  redoRef.current = redoStack;

  // ذخیره خودکار تمام اطلاعات در LocalStorage پس از هر تغییر
  useEffect(() => {
    const result = saveAppData(data);
    if (!result.ok) {
      setStorageError(result.error);
    } else {
      setStorageError(null);
    }
  }, [data]);

  const addDeck = useCallback((rawName: string): ActionResult => {
    const trimmed = rawName.trim();
    if (trimmed.length === 0) {
      return { ok: false, error: 'نام مجموعه نمی‌تواند خالی باشد.' };
    }

    const exists = dataRef.current.decks.some(
      (deck) => deck.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      return { ok: false, error: 'مجموعه‌ای با این نام از قبل وجود دارد.' };
    }

    const newDeck = createDeck(trimmed);
    setData((prev) => ({
      ...prev,
      decks: [newDeck, ...prev.decks],
    }));

    return { ok: true };
  }, []);

  const renameDeck = useCallback(
    (deckId: string, rawNewName: string): ActionResult => {
      const trimmed = rawNewName.trim();
      if (trimmed.length === 0) {
        return { ok: false, error: 'نام مجموعه نمی‌تواند خالی باشد.' };
      }

      const duplicate = dataRef.current.decks.some(
        (deck) =>
          deck.id !== deckId &&
          deck.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicate) {
        return { ok: false, error: 'مجموعه دیگری با این نام وجود دارد.' };
      }

      setData((prev) => ({
        ...prev,
        decks: prev.decks.map((deck) =>
          deck.id === deckId ? { ...deck, name: trimmed } : deck
        ),
      }));

      return { ok: true };
    },
    []
  );

  const deleteDeck = useCallback((deckId: string): void => {
    const current = dataRef.current;
    const isSessionOfDeck = current.activeSession?.deckId === deckId;

    setData((prev) => ({
      ...prev,
      decks: prev.decks.filter((deck) => deck.id !== deckId),
      cards: prev.cards.filter((card) => card.deckId !== deckId),
      activeSession:
        prev.activeSession?.deckId === deckId ? null : prev.activeSession,
    }));

    if (isSessionOfDeck) {
      setUndoStack([]);
      setRedoStack([]);
    }
  }, []);

  const addBasicCard = useCallback(
    (deckId: string, question: string, answer: string): ActionResult => {
      if (question.trim().length === 0 || answer.trim().length === 0) {
        return { ok: false, error: 'سوال و پاسخ کارت نمی‌توانند خالی باشند.' };
      }

      const newCard = createBasicCard(deckId, question, answer);
      setData((prev) => ({
        ...prev,
        cards: [newCard, ...prev.cards],
      }));

      return { ok: true };
    },
    []
  );

  const updateBasicCard = useCallback(
    (cardId: string, question: string, answer: string): ActionResult => {
      const trimmedQuestion = question.trim();
      const trimmedAnswer = answer.trim();
      if (trimmedQuestion.length === 0 || trimmedAnswer.length === 0) {
        return { ok: false, error: 'سوال و پاسخ کارت نمی‌توانند خالی باشند.' };
      }

      setData((prev) => ({
        ...prev,
        cards: prev.cards.map((card) =>
          card.id === cardId
            ? { ...card, question: trimmedQuestion, answer: trimmedAnswer }
            : card
        ),
      }));

      return { ok: true };
    },
    []
  );

  const deleteCard = useCallback((cardId: string): void => {
    const deletedSet = new Set([cardId]);
    const reconciled = reconcileSessionAfterCardDeletion(
      dataRef.current.activeSession,
      deletedSet
    );

    setData((prev) => ({
      ...prev,
      cards: prev.cards.filter((card) => card.id !== cardId),
      activeSession: reconciled.session,
    }));

    if (reconciled.touched) {
      setUndoStack([]);
      setRedoStack([]);
    }
  }, []);

  const addClozeCards = useCallback(
    (deckId: string, template: string): ActionResult => {
      const created = createClozeCardsFromTemplate(deckId, template);
      if (!created.ok) {
        return { ok: false, error: created.error };
      }

      setData((prev) => ({
        ...prev,
        cards: [...created.cards, ...prev.cards],
      }));

      return { ok: true };
    },
    []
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

      setData((prev) => {
        const otherCards = prev.cards.filter(
          (card) => card.cloze?.groupId !== groupId
        );
        return {
          ...prev,
          cards: [...updated.cards, ...otherCards],
          activeSession: reconciled.session,
        };
      });

      if (reconciled.touched) {
        setUndoStack([]);
        setRedoStack([]);
      }

      return { ok: true };
    },
    []
  );

  const deleteClozeGroup = useCallback((groupId: string): void => {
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

    setData((prev) => ({
      ...prev,
      cards: prev.cards.filter((card) => card.cloze?.groupId !== groupId),
      activeSession: reconciled.session,
    }));

    if (reconciled.touched) {
      setUndoStack([]);
      setRedoStack([]);
    }
  }, []);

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

      setUndoStack([]);
      setRedoStack([]);
      setData((prev) => ({
        ...prev,
        activeSession: result.session,
      }));

      return { ok: true };
    },
    []
  );

  const revealAnswer = useCallback((): void => {
    setData((prev) => {
      if (!prev.activeSession) {
        return prev;
      }
      const nextSession = revealSessionAnswer(prev.activeSession);
      if (nextSession === prev.activeSession) {
        return prev;
      }
      return { ...prev, activeSession: nextSession };
    });
  }, []);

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

      // به‌روزرسانی آنی dataRef برای محافظت در برابر دو کلیک متوالی پیش از re-render
      const nextData: AppData = {
        ...current,
        cards: submitted.cards,
        activeSession: submitted.session,
      };
      dataRef.current = nextData;
      setData(nextData);

      // مدیریت تاریخچه Undo/Redo:
      // فقط در جلسه عادی، و در صورت پایان جلسه تاریخچه پاک می‌شود.
      // ثبت پاسخ جدید همیشه Redo قبلی را از بین می‌برد.
      if (submitted.session.mode === 'normal' && !submitted.sessionEnded) {
        const nextUndo = [...undoRef.current, submitted.record];
        undoRef.current = nextUndo;
        redoRef.current = [];
        setUndoStack(nextUndo);
        setRedoStack([]);
      } else {
        undoRef.current = [];
        redoRef.current = [];
        setUndoStack([]);
        setRedoStack([]);
      }

      return { ok: true };
    },
    []
  );

  const finishSessionEarly = useCallback((): void => {
    setData((prev) => {
      if (!prev.activeSession) {
        return prev;
      }
      return {
        ...prev,
        activeSession: finishSessionEarlyDomain(prev.activeSession),
      };
    });
    undoRef.current = [];
    redoRef.current = [];
    setUndoStack([]);
    setRedoStack([]);
  }, []);

  const clearSession = useCallback((): void => {
    setData((prev) => ({
      ...prev,
      activeSession: null,
    }));
    undoRef.current = [];
    redoRef.current = [];
    setUndoStack([]);
    setRedoStack([]);
  }, []);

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

    const nextData: AppData = {
      ...current,
      cards: res.cards,
      activeSession: res.session,
    };
    dataRef.current = nextData;
    undoRef.current = res.undoStack;
    redoRef.current = res.redoStack;

    setData(nextData);
    setUndoStack(res.undoStack);
    setRedoStack(res.redoStack);
  }, []);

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

    const nextData: AppData = {
      ...current,
      cards: res.cards,
      activeSession: res.session,
    };
    dataRef.current = nextData;
    undoRef.current = res.undoStack;
    redoRef.current = res.redoStack;

    setData(nextData);
    setUndoStack(res.undoStack);
    setRedoStack(res.redoStack);
  }, []);

  const updateSettings = useCallback((partial: Partial<AppSettings>): void => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...partial,
      },
    }));
  }, []);

  const importJsonText = useCallback(
    (rawText: string): ImportJsonActionResult => {
      const validated = parseAndValidateImportJson(rawText);
      if (!validated.ok) {
        return { ok: false, error: validated.error };
      }

      setUndoStack([]);
      setRedoStack([]);
      setData((prev) => ({
        ...prev,
        decks: validated.decks,
        cards: validated.cards,
        activeSession: null,
      }));

      return {
        ok: true,
        decksCount: validated.decks.length,
        cardsCount: validated.cards.length,
      };
    },
    []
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