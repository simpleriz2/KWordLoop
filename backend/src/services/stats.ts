import { type ReviewMode } from "@prisma/client";

import { getReviewModeLabel, getReviewWordPair } from "./review";
import { prisma } from "./prisma";
import { getTextByLanguage } from "../utils/language";

const boxKeys = [1, 2, 3, 4] as const;

const createWordLabel = (word: {
  sourceText: string;
  sourceLang: string;
  targetText: string;
  targetLang: string;
}) => {
  const russianText = getTextByLanguage(word, "ru") ?? word.sourceText;
  const koreanText = getTextByLanguage(word, "ko") ?? word.targetText;
  return `${russianText} → ${koreanText}`;
};

const calculateSuccessRate = (correctAnswers: number, totalAnswers: number) => {
  if (totalAnswers === 0) {
    return 0;
  }

  return Math.round((correctAnswers / totalAnswers) * 100);
};

export const getOverviewStats = async (userId: string) => {
  const now = new Date();
  const [totalWords, dueWords, totalReviews, correctReviews] = await Promise.all([
    prisma.word.count({ where: { userId } }),
    prisma.wordProgress.count({
      where: {
        userId,
        OR: [{ nextReview: null }, { nextReview: { lte: now } }],
      },
    }),
    prisma.reviewHistory.count({ where: { userId } }),
    prisma.reviewHistory.count({
      where: {
        userId,
        wasCorrect: true,
      },
    }),
  ]);

  return {
    totalWords,
    dueWords,
    totalReviews,
    successRate: calculateSuccessRate(correctReviews, totalReviews),
  };
};

export const getDetailedStats = async (userId: string) => {
  const now = new Date();
  const [overview, groupedBoxes, hardestWords, lastAnswers] = await Promise.all([
    getOverviewStats(userId),
    prisma.wordProgress.groupBy({
      by: ["box"],
      where: {
        userId,
      },
      _count: {
        box: true,
      },
    }),
    prisma.wordProgress.findMany({
      where: {
        userId,
      },
      include: {
        word: true,
      },
      orderBy: [{ wrongAnswers: "desc" }, { box: "asc" }, { nextReview: "asc" }],
      take: 8,
    }),
    prisma.reviewHistory.findMany({
      where: {
        userId,
      },
      include: {
        word: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 10,
    }),
  ]);

  const wordsByBox = Object.fromEntries(
    boxKeys.map((box) => {
      const match = groupedBoxes.find((entry) => entry.box === box);
      return [box, match?._count.box ?? 0];
    }),
  );

  return {
    overview,
    wordsByBox,
    hardestWords: hardestWords
      .filter((entry) => entry.wrongAnswers > 0 || entry.correctAnswers > 0)
      .map((entry) => {
        const totalAttempts = entry.correctAnswers + entry.wrongAnswers;

        return {
          wordId: entry.wordId,
          label: createWordLabel(entry.word),
          box: entry.box,
          score: entry.score,
          wrongAnswers: entry.wrongAnswers,
          correctAnswers: entry.correctAnswers,
          successRate: calculateSuccessRate(entry.correctAnswers, totalAttempts),
          nextReview: entry.nextReview?.toISOString() ?? null,
          isDue: !entry.nextReview || entry.nextReview <= now,
        };
      }),
    lastAnswers: lastAnswers.map((entry) => {
      const pair = getReviewWordPair(entry.word, entry.mode as ReviewMode);

      return {
        id: entry.id,
        createdAt: entry.createdAt.toISOString(),
        wasCorrect: entry.wasCorrect,
        submittedAnswer: entry.submittedAnswer,
        correctAnswer: pair.correctAnswer,
        promptText: pair.promptText,
        mode: entry.mode,
        modeLabel: getReviewModeLabel(entry.mode as ReviewMode),
        wordLabel: createWordLabel(entry.word),
      };
    }),
  };
};
