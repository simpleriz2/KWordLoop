import { ReviewMode, type ReviewSession, type Word, type WordProgress } from "@prisma/client";

import { HttpError } from "../lib/errors";
import { prisma } from "./prisma";
import { getTextByLanguage, type SupportedLanguage } from "../utils/language";
import { normalizeAnswer } from "../utils/text";

const MAX_BOX = 4;

type ReviewKind = "input" | "choices";

type ReviewConfig = {
  promptLanguage: SupportedLanguage;
  answerLanguage: SupportedLanguage;
  reviewKind: ReviewKind;
  label: string;
};

type ProgressWithWord = WordProgress & {
  word: Word;
};

const REVIEW_CONFIG: Record<ReviewMode, ReviewConfig> = {
  RU_TO_KO_INPUT: {
    promptLanguage: "ru",
    answerLanguage: "ko",
    reviewKind: "input",
    label: "Ввод: с русского на корейский",
  },
  RU_TO_KO_CHOICES: {
    promptLanguage: "ru",
    answerLanguage: "ko",
    reviewKind: "choices",
    label: "Карточки: с русского на корейский",
  },
  KO_TO_RU_INPUT: {
    promptLanguage: "ko",
    answerLanguage: "ru",
    reviewKind: "input",
    label: "Ввод: с корейского на русский",
  },
  KO_TO_RU_CHOICES: {
    promptLanguage: "ko",
    answerLanguage: "ru",
    reviewKind: "choices",
    label: "Карточки: с корейского на русский",
  },
};

const BOX_LABELS: Record<number, string> = {
  1: "New",
  2: "Learning",
  3: "Known",
  4: "Mastered",
};

const BOX_SELECTION_WEIGHTS: Record<number, number> = {
  1: 6,
  2: 4,
  3: 2,
  4: 1,
};

const BOX_REVIEW_INTERVAL_MINUTES: Record<number, number> = {
  1: 0,
  2: 60 * 12,
  3: 60 * 24 * 2,
  4: 60 * 24 * 7,
};

const shuffle = <T>(items: T[]) => {
  const copy = [...items];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
  }

  return copy;
};

const getBoxLabel = (box: number) => {
  return BOX_LABELS[Math.min(MAX_BOX, Math.max(1, box))] ?? "New";
};

const getReviewConfig = (mode: ReviewMode) => {
  return REVIEW_CONFIG[mode];
};

const getWordTextsForMode = (word: Word, mode: ReviewMode) => {
  const config = getReviewConfig(mode);
  const promptText = getTextByLanguage(word, config.promptLanguage);
  const correctAnswer = getTextByLanguage(word, config.answerLanguage);

  if (!promptText || !correctAnswer) {
    throw new HttpError(400, "Word is missing the language pair required for this review mode.");
  }

  return {
    promptText,
    correctAnswer,
    config,
  };
};

const getNextReviewAt = (box: number) => {
  const minutes = BOX_REVIEW_INTERVAL_MINUTES[box] ?? 0;

  if (minutes === 0) {
    return new Date();
  }

  return new Date(Date.now() + minutes * 60 * 1000);
};

const getSessionOrThrow = async (userId: string, sessionId: string) => {
  const session = await prisma.reviewSession.findFirst({
    where: {
      id: sessionId,
      userId,
    },
  });

  if (!session) {
    throw new HttpError(404, "Review session not found.");
  }

  if (session.finishedAt) {
    throw new HttpError(409, "Review session has already been completed.");
  }

  return session;
};

const getProgressEntries = async (
  userId: string,
  sessionId: string,
  dueOnly: boolean,
) => {
  return prisma.wordProgress.findMany({
    where: {
      userId,
      ...(dueOnly ? { OR: [{ nextReview: null }, { nextReview: { lte: new Date() } }] } : {}),
      word: {
        reviewHistories: {
          none: {
            reviewSessionId: sessionId,
          },
        },
      },
    },
    include: {
      word: true,
    },
    orderBy: [{ box: "asc" }, { nextReview: "asc" }],
  });
};

const getCandidateProgressEntries = async (userId: string, sessionId: string) => {
  const dueEntries = await getProgressEntries(userId, sessionId, true);

  if (dueEntries.length > 0) {
    return dueEntries;
  }

  return getProgressEntries(userId, sessionId, false);
};

const pickProgressEntry = (entries: ProgressWithWord[]) => {
  if (entries.length === 0) {
    return null;
  }

  const pool = entries.slice(0, 12);
  const totalWeight = pool.reduce((sum, entry) => {
    return sum + (BOX_SELECTION_WEIGHTS[entry.box] ?? 1);
  }, 0);
  const randomPoint = Math.random() * totalWeight;

  let cursor = 0;

  for (const entry of pool) {
    cursor += BOX_SELECTION_WEIGHTS[entry.box] ?? 1;

    if (randomPoint <= cursor) {
      return entry;
    }
  }

  return pool[0];
};

const buildChoiceOptions = async (userId: string, currentWord: Word, mode: ReviewMode) => {
  const { correctAnswer, config } = getWordTextsForMode(currentWord, mode);
  const otherWords = await prisma.word.findMany({
    where: {
      userId,
      id: {
        not: currentWord.id,
      },
    },
    take: 24,
  });

  const distractors = otherWords
    .map((word) => getTextByLanguage(word, config.answerLanguage))
    .filter((candidate): candidate is string => Boolean(candidate))
    .filter((candidate) => normalizeAnswer(candidate) !== normalizeAnswer(correctAnswer));

  const uniqueDistractors = Array.from(new Set(distractors));

  return shuffle([correctAnswer, ...uniqueDistractors.slice(0, 3)]);
};

const getRemainingCount = async (userId: string, sessionId: string) => {
  const dueCount = await prisma.wordProgress.count({
    where: {
      userId,
      OR: [{ nextReview: null }, { nextReview: { lte: new Date() } }],
      word: {
        reviewHistories: {
          none: {
            reviewSessionId: sessionId,
          },
        },
      },
    },
  });

  if (dueCount > 0) {
    return dueCount;
  }

  return prisma.wordProgress.count({
    where: {
      userId,
      word: {
        reviewHistories: {
          none: {
            reviewSessionId: sessionId,
          },
        },
      },
    },
  });
};

const getSessionSummary = async (userId: string, sessionId: string) => {
  const histories = await prisma.reviewHistory.findMany({
    where: {
      userId,
      reviewSessionId: sessionId,
    },
  });
  const correctAnswers = histories.filter((entry) => entry.wasCorrect).length;

  return {
    answers: histories.length,
    correctAnswers,
    wrongAnswers: histories.length - correctAnswers,
  };
};

const buildQuestionPayload = async (userId: string, session: ReviewSession) => {
  const entries = await getCandidateProgressEntries(userId, session.id);
  const selectedEntry = pickProgressEntry(entries);

  if (!selectedEntry) {
    return null;
  }

  const { promptText, config } = getWordTextsForMode(selectedEntry.word, session.mode);
  const options =
    config.reviewKind === "choices"
      ? await buildChoiceOptions(userId, selectedEntry.word, session.mode)
      : undefined;

  return {
    sessionId: session.id,
    mode: session.mode,
    modeLabel: config.label,
    wordId: selectedEntry.word.id,
    promptText,
    answerKind: config.reviewKind,
    promptLanguage: config.promptLanguage,
    answerLanguage: config.answerLanguage,
    options,
    box: selectedEntry.box,
    boxLabel: getBoxLabel(selectedEntry.box),
    pair: {
      sourceText: selectedEntry.word.sourceText,
      sourceLang: selectedEntry.word.sourceLang,
      targetText: selectedEntry.word.targetText,
      targetLang: selectedEntry.word.targetLang,
    },
  };
};

const finishSession = async (sessionId: string) => {
  return prisma.reviewSession.update({
    where: { id: sessionId },
    data: { finishedAt: new Date() },
  });
};

export const startReviewSession = async (userId: string, mode: ReviewMode) => {
  const session = await prisma.reviewSession.create({
    data: {
      userId,
      mode,
    },
  });
  const question = await buildQuestionPayload(userId, session);

  if (!question) {
    await finishSession(session.id);

    return {
      sessionId: session.id,
      mode,
      modeLabel: getReviewConfig(mode).label,
      question: null,
      completed: true,
      summary: {
        answers: 0,
        correctAnswers: 0,
        wrongAnswers: 0,
      },
    };
  }

  return {
    sessionId: session.id,
    mode,
    modeLabel: getReviewConfig(mode).label,
    question,
    completed: false,
  };
};

export const advanceReviewSession = async (userId: string, sessionId: string) => {
  const session = await getSessionOrThrow(userId, sessionId);
  const question = await buildQuestionPayload(userId, session);

  if (!question) {
    await finishSession(session.id);

    return {
      sessionId: session.id,
      mode: session.mode,
      modeLabel: getReviewConfig(session.mode).label,
      question: null,
      completed: true,
      summary: await getSessionSummary(userId, session.id),
    };
  }

  return {
    sessionId: session.id,
    mode: session.mode,
    modeLabel: getReviewConfig(session.mode).label,
    question,
    completed: false,
  };
};

export const answerReviewQuestion = async (
  userId: string,
  payload: { sessionId: string; wordId: string; answer: string },
) => {
  const session = await getSessionOrThrow(userId, payload.sessionId);
  const currentEntry = await prisma.wordProgress.findFirst({
    where: {
      userId,
      wordId: payload.wordId,
    },
    include: {
      word: true,
    },
  });

  if (!currentEntry) {
    throw new HttpError(404, "Word progress not found for this user.");
  }

  const existingAnswer = await prisma.reviewHistory.findFirst({
    where: {
      userId,
      reviewSessionId: session.id,
      wordId: payload.wordId,
    },
  });

  if (existingAnswer) {
    throw new HttpError(409, "This word has already been answered in the current session.");
  }

  const { correctAnswer, config } = getWordTextsForMode(currentEntry.word, session.mode);
  const submittedAnswer = payload.answer.trim();
  const isCorrect = normalizeAnswer(submittedAnswer) === normalizeAnswer(correctAnswer);
  const previousBox = currentEntry.box;
  const nextBox = isCorrect
    ? Math.min(MAX_BOX, currentEntry.box + (config.reviewKind === "input" ? 2 : 1))
    : 1;
  const scoreDelta = isCorrect ? (config.reviewKind === "input" ? 2 : 1) : 0;

  const updatedProgress = await prisma.$transaction(async (transaction) => {
    const progress = await transaction.wordProgress.update({
      where: {
        userId_wordId: {
          userId,
          wordId: payload.wordId,
        },
      },
      data: {
        box: nextBox,
        score: {
          increment: scoreDelta,
        },
        correctAnswers: isCorrect
          ? {
              increment: 1,
            }
          : undefined,
        wrongAnswers: !isCorrect
          ? {
              increment: 1,
            }
          : undefined,
        lastReview: new Date(),
        nextReview: getNextReviewAt(nextBox),
      },
    });

    await transaction.reviewHistory.create({
      data: {
        userId,
        wordId: payload.wordId,
        reviewSessionId: session.id,
        wasCorrect: isCorrect,
        submittedAnswer,
        mode: session.mode,
      },
    });

    return progress;
  });

  return {
    sessionId: session.id,
    result: {
      isCorrect,
      submittedAnswer,
      correctAnswer,
      previousBox,
      nextBox: updatedProgress.box,
      nextBoxLabel: getBoxLabel(updatedProgress.box),
      score: updatedProgress.score,
      nextReview: updatedProgress.nextReview?.toISOString() ?? null,
      message: isCorrect
        ? config.reviewKind === "input"
          ? "Отлично. Ввод засчитан как сильный ответ."
          : "Верно. Слово поднялось на один бокс."
        : "Промах. Слово вернулось в box 1.",
    },
    remaining: await getRemainingCount(userId, session.id),
  };
};

export const getReviewModeLabel = (mode: ReviewMode) => {
  return getReviewConfig(mode).label;
};

export const getReviewWordPair = (word: Word, mode: ReviewMode) => {
  return getWordTextsForMode(word, mode);
};
