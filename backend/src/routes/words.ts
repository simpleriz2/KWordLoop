import { Router } from "express";
import { z } from "zod";

import { asyncHandler } from "../lib/async-handler";
import { HttpError } from "../lib/errors";
import { prisma } from "../services/prisma";
import { resolveWordLanguages } from "../utils/language";

const languageSchema = z.enum(["ru", "ko"]);

const wordInputSchema = z.object({
  sourceText: z.string().trim().min(1),
  targetText: z.string().trim().min(1),
  sourceLang: languageSchema.optional(),
  targetLang: languageSchema.optional(),
});

const querySchema = z.object({
  search: z.string().trim().optional(),
});

const paramsSchema = z.object({
  id: z.string().min(1),
});

const serializeWord = (word: {
  id: string;
  sourceText: string;
  sourceLang: string;
  targetText: string;
  targetLang: string;
  createdAt: Date;
  updatedAt: Date;
  progressEntries: Array<{
    box: number;
    score: number;
    correctAnswers: number;
    wrongAnswers: number;
    lastReview: Date | null;
    nextReview: Date | null;
  }>;
}) => {
  const progress = word.progressEntries[0];
  const nextReview = progress?.nextReview ?? null;

  return {
    id: word.id,
    sourceText: word.sourceText,
    sourceLang: word.sourceLang,
    targetText: word.targetText,
    targetLang: word.targetLang,
    createdAt: word.createdAt.toISOString(),
    updatedAt: word.updatedAt.toISOString(),
    progress: progress
      ? {
          box: progress.box,
          score: progress.score,
          correctAnswers: progress.correctAnswers,
          wrongAnswers: progress.wrongAnswers,
          lastReview: progress.lastReview?.toISOString() ?? null,
          nextReview: nextReview?.toISOString() ?? null,
          isDue: !nextReview || nextReview <= new Date(),
        }
      : null,
  };
};

export const wordsRouter = Router();

wordsRouter.get(
  "/words",
  asyncHandler(async (request, response) => {
    const query = querySchema.parse(request.query);

    const words = await prisma.word.findMany({
      where: {
        userId: request.currentUser!.id,
        ...(query.search
          ? {
              OR: [
                { sourceText: { contains: query.search, mode: "insensitive" } },
                { targetText: { contains: query.search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        progressEntries: {
          where: { userId: request.currentUser!.id },
          take: 1,
        },
      },
      orderBy: [{ updatedAt: "desc" }],
    });

    response.json({
      words: words.map(serializeWord),
    });
  }),
);

wordsRouter.post(
  "/words",
  asyncHandler(async (request, response) => {
    const payload = wordInputSchema.parse(request.body);
    const languages = resolveWordLanguages(payload);

    const createdWord = await prisma.$transaction(async (transaction) => {
      const word = await transaction.word.create({
        data: {
          userId: request.currentUser!.id,
          sourceText: payload.sourceText.trim(),
          targetText: payload.targetText.trim(),
          sourceLang: languages.sourceLang,
          targetLang: languages.targetLang,
        },
      });

      await transaction.wordProgress.create({
        data: {
          userId: request.currentUser!.id,
          wordId: word.id,
          box: 1,
          nextReview: new Date(),
        },
      });

      return transaction.word.findUniqueOrThrow({
        where: { id: word.id },
        include: {
          progressEntries: {
            where: { userId: request.currentUser!.id },
            take: 1,
          },
        },
      });
    });

    response.status(201).json({
      word: serializeWord(createdWord),
    });
  }),
);

wordsRouter.put(
  "/words/:id",
  asyncHandler(async (request, response) => {
    const params = paramsSchema.parse(request.params);
    const payload = wordInputSchema.parse(request.body);
    const languages = resolveWordLanguages(payload);

    const existingWord = await prisma.word.findFirst({
      where: {
        id: params.id,
        userId: request.currentUser!.id,
      },
    });

    if (!existingWord) {
      throw new HttpError(404, "Word not found.");
    }

    const updatedWord = await prisma.word.update({
      where: { id: existingWord.id },
      data: {
        sourceText: payload.sourceText.trim(),
        targetText: payload.targetText.trim(),
        sourceLang: languages.sourceLang,
        targetLang: languages.targetLang,
      },
      include: {
        progressEntries: {
          where: { userId: request.currentUser!.id },
          take: 1,
        },
      },
    });

    response.json({
      word: serializeWord(updatedWord),
    });
  }),
);

wordsRouter.delete(
  "/words/:id",
  asyncHandler(async (request, response) => {
    const params = paramsSchema.parse(request.params);
    const result = await prisma.word.deleteMany({
      where: {
        id: params.id,
        userId: request.currentUser!.id,
      },
    });

    if (result.count === 0) {
      throw new HttpError(404, "Word not found.");
    }

    response.status(204).send();
  }),
);
