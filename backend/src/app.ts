import cors from "cors";
import express, { type ErrorRequestHandler } from "express";

import { env } from "./config/env";
import { HttpError } from "./lib/errors";
import { currentUserMiddleware } from "./middleware/current-user";
import { healthRouter } from "./routes/health";
import { meRouter } from "./routes/me";
import { statsRouter } from "./routes/stats";
import { testRouter } from "./routes/test";
import { wordsRouter } from "./routes/words";

export const createApp = () => {
  const app = express();

  app.use(
    cors({
      origin: env.CORS_ORIGIN,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.get("/", (_request, response) => {
    response.json({
      name: "kwordloop-backend",
      status: "ok",
      docs: {
        health: "/api/health",
        me: "/api/me",
        words: "/api/words",
        testStart: "/api/test/start",
        testAnswer: "/api/test/answer",
        testNext: "/api/test/next?sessionId=<sessionId>",
        stats: "/api/stats",
      },
    });
  });

  app.use("/api", healthRouter);
  app.use("/api", currentUserMiddleware, meRouter, wordsRouter, testRouter, statsRouter);

  app.use((_request, response) => {
    response.status(404).json({
      message: "Route not found.",
    });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    const statusCode = error instanceof HttpError ? error.statusCode : 500;
    const message = error instanceof Error ? error.message : "Unexpected server error.";

    if (statusCode >= 500) {
      console.error("Unhandled application error", error);
    }

    response.status(statusCode).json({
      message,
      details: error instanceof HttpError ? error.details : undefined,
    });
  };

  app.use(errorHandler);

  return app;
};
