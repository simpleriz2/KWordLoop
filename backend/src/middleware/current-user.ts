import { z } from "zod";

import { asyncHandler } from "../lib/async-handler";
import { HttpError } from "../lib/errors";
import { validateTelegramInitData } from "../lib/telegram-auth";
import { upsertUserByTelegramId } from "../services/current-user";

const browserHeadersSchema = z.object({
  telegramId: z.string().regex(/^\d+$/),
  username: z.string().trim().min(1).max(64).optional(),
  platform: z.enum(["telegram", "browser"]).optional(),
});

export const currentUserMiddleware = asyncHandler(async (request, _response, next) => {
  const initData = request.header("x-telegram-init-data")?.trim();
  const platform = request.header("x-client-platform") ?? undefined;

  if (initData) {
    const telegramUser = validateTelegramInitData(initData);
    const username =
      telegramUser.username ??
      [telegramUser.first_name, telegramUser.last_name].filter(Boolean).join(" ") ??
      null;

    request.currentUser = await upsertUserByTelegramId({
      telegramId: BigInt(telegramUser.id),
      username: username || null,
      isTelegramUser: true,
    });

    next();
    return;
  }

  if (platform === "telegram") {
    throw new HttpError(401, "Telegram Mini App session is missing init data.");
  }

  const parsedHeaders = browserHeadersSchema.safeParse({
    telegramId: request.header("x-telegram-id") ?? undefined,
    username: request.header("x-telegram-username") ?? undefined,
    platform,
  });

  if (!parsedHeaders.success) {
    throw new HttpError(400, "Missing or invalid user headers.", parsedHeaders.error.flatten().fieldErrors);
  }

  request.currentUser = await upsertUserByTelegramId({
    telegramId: BigInt(parsedHeaders.data.telegramId),
    username: parsedHeaders.data.username ?? null,
    isTelegramUser: parsedHeaders.data.platform === "telegram",
  });

  next();
});
