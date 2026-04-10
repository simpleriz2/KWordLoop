import type { User } from "@prisma/client";

import { prisma } from "./prisma";

type UpsertUserInput = {
  telegramId: bigint;
  username?: string | null;
  isTelegramUser: boolean;
};

export const upsertUserByTelegramId = async ({
  telegramId,
  username,
  isTelegramUser,
}: UpsertUserInput): Promise<User> => {
  return prisma.user.upsert({
    where: {
      telegramId,
    },
    update: {
      username: username ?? undefined,
      isTelegramUser: isTelegramUser || undefined,
    },
    create: {
      telegramId,
      username: username ?? null,
      isTelegramUser,
    },
  });
};
