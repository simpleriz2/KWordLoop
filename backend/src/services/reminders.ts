import { Markup, type Telegraf } from "telegraf";

import { env } from "../config/env";
import { prisma } from "./prisma";

let reminderTimer: NodeJS.Timeout | null = null;

const isHttpsMiniAppUrl = () => env.MINI_APP_URL.startsWith("https://");

const buildReminderMessage = (dueCount: number) => {
  const text = `Напоминание: у тебя ${dueCount} слов(а) для повторения.`;

  if (isHttpsMiniAppUrl()) {
    return {
      text,
      extra: Markup.inlineKeyboard([Markup.button.webApp("Открыть приложение", env.MINI_APP_URL)]),
    };
  }

  return {
    text: `${text}\n\nОткрыть в браузере: ${env.MINI_APP_URL}`,
    extra: undefined,
  };
};

const sendReminders = async (bot: Telegraf) => {
  const cooldownThreshold = new Date(
    Date.now() - env.REMINDER_COOLDOWN_MINUTES * 60 * 1000,
  );
  const users = await prisma.user.findMany({
    where: {
      isTelegramUser: true,
      remindersEnabled: true,
      OR: [{ lastReminderSentAt: null }, { lastReminderSentAt: { lte: cooldownThreshold } }],
    },
  });

  for (const user of users) {
    const dueCount = await prisma.wordProgress.count({
      where: {
        userId: user.id,
        OR: [{ nextReview: null }, { nextReview: { lte: new Date() } }],
      },
    });

    if (dueCount === 0) {
      continue;
    }

    try {
      const reply = buildReminderMessage(dueCount);

      await bot.telegram.sendMessage(
        Number(user.telegramId),
        reply.text,
        reply.extra,
      );

      await prisma.user.update({
        where: {
          id: user.id,
        },
        data: {
          lastReminderSentAt: new Date(),
        },
      });
    } catch (error) {
      console.error(`Failed to send reminder to telegram user ${user.telegramId.toString()}`, error);
    }
  }
};

export const startReminderService = (bot: Telegraf | null) => {
  if (!bot || reminderTimer) {
    return;
  }

  const run = () => {
    void sendReminders(bot).catch((error) => {
      console.error("Reminder service iteration failed", error);
    });
  };

  run();
  reminderTimer = setInterval(run, env.REMINDER_INTERVAL_MS);
  reminderTimer.unref();
};

export const stopReminderService = () => {
  if (!reminderTimer) {
    return;
  }

  clearInterval(reminderTimer);
  reminderTimer = null;
};
