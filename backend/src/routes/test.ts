import { ReviewMode } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import { asyncHandler } from "../lib/async-handler";
import {
  advanceReviewSession,
  answerReviewQuestion,
  startReviewSession,
} from "../services/review";

const reviewModeSchema = z.nativeEnum(ReviewMode);

const startTestSchema = z.object({
  mode: reviewModeSchema,
});

const answerSchema = z.object({
  sessionId: z.string().min(1),
  wordId: z.string().min(1),
  answer: z.string().trim().min(1),
});

const nextSchema = z.object({
  sessionId: z.string().min(1),
});

export const testRouter = Router();

testRouter.post(
  "/test/start",
  asyncHandler(async (request, response) => {
    const payload = startTestSchema.parse(request.body);
    const session = await startReviewSession(request.currentUser!.id, payload.mode);
    response.status(201).json(session);
  }),
);

testRouter.post(
  "/test/answer",
  asyncHandler(async (request, response) => {
    const payload = answerSchema.parse(request.body);
    const result = await answerReviewQuestion(request.currentUser!.id, payload);
    response.json(result);
  }),
);

testRouter.get(
  "/test/next",
  asyncHandler(async (request, response) => {
    const payload = nextSchema.parse(request.query);
    const nextQuestion = await advanceReviewSession(request.currentUser!.id, payload.sessionId);
    response.json(nextQuestion);
  }),
);
