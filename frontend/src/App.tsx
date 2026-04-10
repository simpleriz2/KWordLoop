import { startTransition, useDeferredValue, useEffect, useEffectEvent, useState } from "react";

import { api } from "./lib/api";
import { detectLanguage, getOppositeLanguage } from "./lib/language";
import { getClientIdentity } from "./lib/session";
import { initializeTelegramApp } from "./lib/telegram";
import type {
  AnswerReviewResponse,
  ClientIdentity,
  MeResponse,
  ReviewMode,
  StartReviewResponse,
  StatsResponse,
  WordItem,
} from "./types";

type View = "home" | "words" | "editor" | "test" | "stats";

type Notice = {
  tone: "success" | "error";
  text: string;
} | null;

type WordDraft = {
  sourceText: string;
  targetText: string;
  sourceLang: "ru" | "ko";
  targetLang: "ru" | "ko";
};

type ReviewState = {
  sessionId: string | null;
  mode: ReviewMode | null;
  modeLabel: string;
  question: StartReviewResponse["question"];
  completed: boolean;
  summary?: StartReviewResponse["summary"];
  lastResult: AnswerReviewResponse["result"] | null;
  remaining: number;
};

const reviewModes: Array<{
  mode: ReviewMode;
  title: string;
  description: string;
}> = [
  {
    mode: "RU_TO_KO_INPUT",
    title: "Ввод: с русского на корейский",
    description: "Введите корейский ответ по русской подсказке.",
  },
  {
    mode: "RU_TO_KO_CHOICES",
    title: "Карточки: с русского на корейский",
    description: "Выберите правильный корейский вариант.",
  },
  {
    mode: "KO_TO_RU_INPUT",
    title: "Ввод: с корейского на русский",
    description: "Введите русский перевод по корейскому слову.",
  },
  {
    mode: "KO_TO_RU_CHOICES",
    title: "Карточки: с корейского на русский",
    description: "Выберите правильный русский перевод.",
  },
];

const emptyDraft: WordDraft = {
  sourceText: "",
  targetText: "",
  sourceLang: "ru",
  targetLang: "ko",
};

const emptyReviewState: ReviewState = {
  sessionId: null,
  mode: null,
  modeLabel: "",
  question: null,
  completed: false,
  summary: undefined,
  lastResult: null,
  remaining: 0,
};

export default function App() {
  const [identity] = useState<ClientIdentity>(() => getClientIdentity());
  const [activeView, setActiveView] = useState<View>("home");
  const [profile, setProfile] = useState<MeResponse["user"] | null>(null);
  const [overview, setOverview] = useState<MeResponse["overview"] | null>(null);
  const [words, setWords] = useState<WordItem[]>([]);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isSavingWord, setIsSavingWord] = useState(false);
  const [isReviewBusy, setIsReviewBusy] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [draft, setDraft] = useState<WordDraft>(emptyDraft);
  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [reviewState, setReviewState] = useState<ReviewState>(emptyReviewState);
  const [answerInput, setAnswerInput] = useState("");
  const deferredSearch = useDeferredValue(searchValue);

  const visibleWords = words.filter((word) => {
    const needle = deferredSearch.trim().toLocaleLowerCase();

    if (!needle) {
      return true;
    }

    return (
      word.sourceText.toLocaleLowerCase().includes(needle) ||
      word.targetText.toLocaleLowerCase().includes(needle)
    );
  });

  const syncDraftLanguages = (nextDraft: WordDraft) => {
    const sourceGuess = detectLanguage(nextDraft.sourceText);
    const targetGuess = detectLanguage(nextDraft.targetText);

    if (sourceGuess) {
      nextDraft.sourceLang = sourceGuess;
      nextDraft.targetLang = getOppositeLanguage(sourceGuess);
    }

    if (!sourceGuess && targetGuess) {
      nextDraft.targetLang = targetGuess;
      nextDraft.sourceLang = getOppositeLanguage(targetGuess);
    }

    if (nextDraft.sourceLang === nextDraft.targetLang) {
      nextDraft.targetLang = getOppositeLanguage(nextDraft.sourceLang);
    }

    return nextDraft;
  };

  const refreshAll = useEffectEvent(async () => {
    const [meResponse, wordsResponse, statsResponse] = await Promise.all([
      api.getMe(identity),
      api.getWords(identity),
      api.getStats(identity),
    ]);

    startTransition(() => {
      setProfile(meResponse.user);
      setOverview(meResponse.overview);
      setWords(wordsResponse.words);
      setStats(statsResponse);
    });
  });

  useEffect(() => {
    initializeTelegramApp();

    const bootstrap = async () => {
      try {
        await refreshAll();
      } catch (error) {
        setNotice({
          tone: "error",
          text: error instanceof Error ? error.message : "Не удалось загрузить приложение.",
        });
      } finally {
        setIsBootstrapping(false);
      }
    };

    void bootstrap();
  }, []);

  const resetDraft = () => {
    setDraft(emptyDraft);
    setEditingWordId(null);
  };

  const openCreateForm = () => {
    resetDraft();
    setActiveView("editor");
  };

  const openEditForm = (word: WordItem) => {
    setDraft({
      sourceText: word.sourceText,
      targetText: word.targetText,
      sourceLang: word.sourceLang,
      targetLang: word.targetLang,
    });
    setEditingWordId(word.id);
    setActiveView("editor");
  };

  const saveWord = async () => {
    setIsSavingWord(true);
    setNotice(null);

    try {
      const payload = {
        sourceText: draft.sourceText.trim(),
        targetText: draft.targetText.trim(),
        sourceLang: draft.sourceLang,
        targetLang: draft.targetLang,
      };

      if (editingWordId) {
        await api.updateWord(identity, editingWordId, payload);
        setNotice({ tone: "success", text: "Слово обновлено." });
      } else {
        await api.createWord(identity, payload);
        setNotice({ tone: "success", text: "Слово добавлено." });
      }

      await refreshAll();
      resetDraft();
      setActiveView("words");
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Не удалось сохранить слово.",
      });
    } finally {
      setIsSavingWord(false);
    }
  };

  const removeWord = async (wordId: string) => {
    if (!window.confirm("Удалить это слово?")) {
      return;
    }

    try {
      await api.deleteWord(identity, wordId);
      await refreshAll();
      setNotice({ tone: "success", text: "Слово удалено." });
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Не удалось удалить слово.",
      });
    }
  };

  const startReview = async (mode: ReviewMode) => {
    setIsReviewBusy(true);
    setNotice(null);

    try {
      const response = await api.startReview(identity, mode);

      setReviewState({
        sessionId: response.sessionId,
        mode: response.mode,
        modeLabel: response.modeLabel,
        question: response.question,
        completed: response.completed,
        summary: response.summary,
        lastResult: null,
        remaining: 0,
      });
      setAnswerInput("");
      setActiveView("test");

      if (response.completed) {
        setNotice({ tone: "success", text: "Сейчас нет слов для повторения в этом режиме." });
      }
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Не удалось запустить тренировку.",
      });
    } finally {
      setIsReviewBusy(false);
    }
  };

  const submitReviewAnswer = async (answer: string) => {
    if (!reviewState.sessionId || !reviewState.question) {
      return;
    }

    setIsReviewBusy(true);

    try {
      const response = await api.answerReview(identity, {
        sessionId: reviewState.sessionId,
        wordId: reviewState.question.wordId,
        answer,
      });

      startTransition(() => {
        setReviewState((current) => ({
          ...current,
          lastResult: response.result,
          remaining: response.remaining,
        }));
      });

      await refreshAll();
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Не удалось отправить ответ.",
      });
    } finally {
      setIsReviewBusy(false);
    }
  };

  const loadNextReviewQuestion = async () => {
    if (!reviewState.sessionId) {
      return;
    }

    setIsReviewBusy(true);

    try {
      const response = await api.getNextReviewQuestion(identity, reviewState.sessionId);

      setReviewState({
        sessionId: response.sessionId,
        mode: response.mode,
        modeLabel: response.modeLabel,
        question: response.question,
        completed: response.completed,
        summary: response.summary,
        lastResult: null,
        remaining: 0,
      });
      setAnswerInput("");
      await refreshAll();
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Не удалось загрузить следующее слово.",
      });
    } finally {
      setIsReviewBusy(false);
    }
  };

  const renderHome = () => {
    if (!overview) {
      return null;
    }

    return (
      <section className="home-screen animate-pop-in">
        <div className="home-total-card">
          <span className="home-eyebrow">
            {profile ? `Привет, ${profile.username}` : "Тренировка слов"}
          </span>
          <span className="home-total-label">Всего слов</span>
          <strong className="home-total-value">{overview.totalWords}</strong>
          <p className="home-total-copy">
            К повторению сейчас {overview.dueWords}, успешность {overview.successRate}%.
          </p>
        </div>

        <div className="home-shortcuts">
          <button type="button" className="home-primary-button" onClick={openCreateForm}>
            Добавить слово
          </button>
          <button type="button" className="ghost-button home-shortcut-button" onClick={() => setActiveView("words")}>
            Открыть словарь
          </button>
          <button type="button" className="ghost-button home-shortcut-button" onClick={() => setActiveView("stats")}>
            Открыть статистику
          </button>
        </div>

        <div className="home-mode-grid">
          {reviewModes.map((item) => (
            <button
              key={item.mode}
              type="button"
              className="home-mode-button"
              onClick={() => void startReview(item.mode)}
              disabled={isReviewBusy}
            >
              {item.title}
              <span>{item.description}</span>
            </button>
          ))}
        </div>
      </section>
    );
  };

  const renderWords = () => (
    <section className="view-shell animate-pop-in">
      <button type="button" className="back-link" onClick={() => setActiveView("home")}>
        Назад
      </button>

      <div className="section-header">
        <div>
          <h2>Слова</h2>
          <p className="section-copy">Поиск, редактирование и удаление словаря.</p>
        </div>
        <button type="button" className="ghost-button" onClick={openCreateForm}>
          Добавить
        </button>
      </div>

      <div className="toolbar">
        <input
          className="text-input"
          placeholder="Поиск по словам"
          value={searchValue}
          onChange={(event) => setSearchValue(event.target.value)}
        />
        <span className="subtle-copy">{visibleWords.length}</span>
      </div>

      <div className="stack-list">
        {visibleWords.length > 0 ? (
          visibleWords.map((word) => (
            <article key={word.id} className="word-card">
              <div className="word-main">
                <div className="word-pair">
                  <strong>{word.sourceText}</strong>
                  <span className="word-arrow">→</span>
                  <strong>{word.targetText}</strong>
                </div>
                <div className="word-meta">
                  <span className="badge">{word.sourceLang.toUpperCase()}</span>
                  <span className="badge">{word.targetLang.toUpperCase()}</span>
                  <span className="badge">Box {word.progress?.box ?? 1}</span>
                </div>
              </div>

              <div className="word-actions">
                <button type="button" className="ghost-button" onClick={() => openEditForm(word)}>
                  Изменить
                </button>
                <button type="button" className="ghost-button danger-button" onClick={() => void removeWord(word.id)}>
                  Удалить
                </button>
              </div>
            </article>
          ))
        ) : (
          <div className="empty-state">Слова не найдены.</div>
        )}
      </div>
    </section>
  );

  const renderEditor = () => (
    <section className="editor-screen animate-pop-in">
      <button
        type="button"
        className="back-link"
        onClick={() => {
          resetDraft();
          setActiveView("home");
        }}
      >
        Назад
      </button>

      <div className="editor-fields">
        <label className="field">
          <span>Русский</span>
          <input
            className="text-input"
            value={draft.sourceLang === "ru" ? draft.sourceText : draft.targetText}
            onChange={(event) => {
              const russianValue = event.target.value;
              setDraft((current) =>
                syncDraftLanguages({
                  sourceText: russianValue,
                  targetText: current.sourceLang === "ko" ? current.sourceText : current.targetText,
                  sourceLang: "ru",
                  targetLang: "ko",
                }),
              );
            }}
            placeholder="Например: дом"
          />
        </label>

        <label className="field">
          <span>Корейский</span>
          <input
            className="text-input"
            value={draft.sourceLang === "ko" ? draft.sourceText : draft.targetText}
            onChange={(event) => {
              const koreanValue = event.target.value;
              setDraft((current) =>
                syncDraftLanguages({
                  sourceText: current.sourceLang === "ru" ? current.sourceText : current.targetText,
                  targetText: koreanValue,
                  sourceLang: "ru",
                  targetLang: "ko",
                }),
              );
            }}
            placeholder="Например: 집"
          />
        </label>
      </div>

      <button
        type="button"
        className="primary-button editor-save-button"
        disabled={isSavingWord || !draft.sourceText.trim() || !draft.targetText.trim()}
        onClick={() => void saveWord()}
      >
        {isSavingWord ? "Сохранение..." : "Сохранить"}
      </button>
    </section>
  );

  const renderTest = () => (
    <section className="test-screen animate-pop-in">
      <button
        type="button"
        className="back-link"
        onClick={() => {
          setReviewState(emptyReviewState);
          setAnswerInput("");
          setActiveView("home");
        }}
      >
        Отменить тест
      </button>

      {reviewState.completed ? (
        <div className="result-card test-result-card">
          <h3>Сессия завершена</h3>
          <p>
            Ответов: {reviewState.summary?.answers ?? 0} · Верно: {reviewState.summary?.correctAnswers ?? 0} · Ошибок:{" "}
            {reviewState.summary?.wrongAnswers ?? 0}
          </p>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setReviewState(emptyReviewState);
              setAnswerInput("");
              setActiveView("home");
            }}
          >
            Ещё раз
          </button>
        </div>
      ) : null}

      {reviewState.question ? (
        <>
          <div className="test-word-card">
            <strong className="test-word">{reviewState.question.promptText}</strong>
          </div>

          {!reviewState.lastResult ? (
            reviewState.question.answerKind === "input" ? (
              <div className="test-answer-block">
                <input
                  className="text-input test-input"
                  value={answerInput}
                  onChange={(event) => setAnswerInput(event.target.value)}
                  placeholder="Введите перевод"
                />
                <button
                  type="button"
                  className="primary-button"
                  disabled={isReviewBusy || !answerInput.trim()}
                  onClick={() => void submitReviewAnswer(answerInput)}
                >
                  {isReviewBusy ? "Проверяем..." : "Ответить"}
                </button>
              </div>
            ) : (
              <div className="choices-grid test-choices-grid">
                {reviewState.question.options?.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className="choice-button test-choice-button"
                    disabled={isReviewBusy}
                    onClick={() => void submitReviewAnswer(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className={`result-card test-result-card animate-pop-in ${reviewState.lastResult.isCorrect ? 'correct' : 'wrong animate-shake'}`}>
              <h3>{reviewState.lastResult.isCorrect ? "Верно" : "Неверно"}</h3>
              <p>
                Правильный ответ: <strong>{reviewState.lastResult.correctAnswer}</strong>
              </p>
              <button
                type="button"
                className="primary-button"
                disabled={isReviewBusy}
                onClick={() => void loadNextReviewQuestion()}
              >
                {isReviewBusy ? "Загрузка..." : "Следующее слово"}
              </button>
            </div>
          )}
        </>
      ) : null}

      {!reviewState.question && !reviewState.completed ? <div className="empty-state">Загружаем тест...</div> : null}
    </section>
  );

  const renderStats = () => (
    <section className="view-shell animate-pop-in">
      <button type="button" className="back-link" onClick={() => setActiveView("home")}>
        Назад
      </button>

      <div className="section-header">
        <div>
          <h2>Статистика</h2>
          <p className="section-copy">Короткий срез по текущему прогрессу.</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-tile">
          <span>Всего слов</span>
          <strong>{overview?.totalWords ?? 0}</strong>
        </div>
        <div className="stat-tile">
          <span>К повторению</span>
          <strong>{overview?.dueWords ?? 0}</strong>
        </div>
        <div className="stat-tile">
          <span>Успешность</span>
          <strong>{overview?.successRate ?? 0}%</strong>
        </div>
        <div className="stat-tile">
          <span>Ответов</span>
          <strong>{overview?.totalReviews ?? 0}</strong>
        </div>
      </div>

      <div className="stack-list">
        {stats?.hardestWords.length ? (
          stats.hardestWords.slice(0, 6).map((item) => (
            <article key={item.wordId} className="word-card">
              <div className="word-main">
                <strong>{item.label}</strong>
                <div className="word-meta">
                  <span className="badge">Box {item.box}</span>
                  <span className="badge">{item.successRate}%</span>
                </div>
              </div>
            </article>
          ))
        ) : (
          <div className="empty-state">Статистика появится после первых тренировок.</div>
        )}
      </div>
    </section>
  );

  return (
    <main className={`app-shell ${activeView === "home" ? "app-shell-home" : ""}`}>
      {notice ? (
        <div className={`notice notice-${notice.tone}`}>
          <span>{notice.text}</span>
          <button type="button" className="notice-dismiss" onClick={() => setNotice(null)}>
            ×
          </button>
        </div>
      ) : null}

      {isBootstrapping ? (
        <section className="loading-state">
          <h2>Загрузка</h2>
          <p>Загружаем слова и профиль.</p>
        </section>
      ) : null}

      {!isBootstrapping && activeView === "home" ? renderHome() : null}

      {!isBootstrapping && activeView !== "home" ? (
        <section className="screen-shell">
          {activeView === "words" ? renderWords() : null}
          {activeView === "editor" ? renderEditor() : null}
          {activeView === "test" ? renderTest() : null}
          {activeView === "stats" ? renderStats() : null}
        </section>
      ) : null}
    </main>
  );
}
