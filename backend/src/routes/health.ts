import { Router } from "express";

import { prisma } from "../services/prisma";

export const healthRouter = Router();

healthRouter.get("/health", async (_request, response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    response.json({
      status: "ok",
      service: "backend",
      database: "up",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check failed", error);

    response.status(503).json({
      status: "error",
      service: "backend",
      database: "down",
      timestamp: new Date().toISOString(),
    });
  }
});

