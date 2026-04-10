import { Router } from "express";

import { asyncHandler } from "../lib/async-handler";
import { getDetailedStats } from "../services/stats";

export const statsRouter = Router();

statsRouter.get(
  "/stats",
  asyncHandler(async (request, response) => {
    const stats = await getDetailedStats(request.currentUser!.id);
    response.json(stats);
  }),
);
