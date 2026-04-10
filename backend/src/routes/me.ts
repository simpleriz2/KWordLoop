import { Router } from "express";

import { asyncHandler } from "../lib/async-handler";
import { getOverviewStats } from "../services/stats";

export const meRouter = Router();

meRouter.get(
  "/me",
  asyncHandler(async (request, response) => {
    const currentUser = request.currentUser!;
    const overview = await getOverviewStats(currentUser.id);

    response.json({
      user: {
        id: currentUser.id,
        telegramId: currentUser.telegramId.toString(),
        username: currentUser.username ?? "Learner",
        isTelegramUser: currentUser.isTelegramUser,
      },
      overview,
    });
  }),
);
