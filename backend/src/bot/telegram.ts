import { Markup, Telegraf } from "telegraf";

import { env } from "../config/env";
import { upsertUserByTelegramId } from "../services/current-user";
import { prisma } from "../services/prisma";
import { getDetailedStats } from "../services/stats";

let bot: Telegraf | null = null;
let launchRetryTimer: NodeJS.Timeout | null = null;

const isHttpsMiniAppUrl = () => env.MINI_APP_URL.startsWith("https://");

const buildMiniAppReply = (buttonLabel: string, message: string) => {
  if (isHttpsMiniAppUrl()) {
    return {
      text: message,
      extra: Markup.inlineKeyboard([Markup.button.webApp(buttonLabel, env.MINI_APP_URL)]),
    };
  }

  return {
    text: `${message}\n\nОткрыть в браузере: ${env.MINI_APP_URL}`,
    extra: undefined,
  };
};

const upsertTelegramContextUser = async (telegramUser: {
  id: number;
  username?: string;
  first_name?: string;
}) => {
  return upsertUserByTelegramId({
    telegramId: BigInt(telegramUser.id),
    username: telegramUser.username ?? telegramUser.first_name ?? null,
    isTelegramUser: true,
  });
};

export const startTelegramBot = async () => {
  if (!env.TELEGRAM_BOT_TOKEN) {
    console.log("Telegram bot token is missing, bot startup skipped.");
    return null;
  }

  bot = new Telegraf(env.TELEGRAM_BOT_TOKEN);

  bot.start(async (context) => {
    if (!context.from) {
      return;
    }

    await upsertTelegramContextUser(context.from);

    const reply = buildMiniAppReply(
      "Открыть приложение",
      "Привет! Я помогу тебе повторять твой словарный запас. Жми на кнопку снизу и начинай работу.",
    );

    await context.reply(reply.text, reply.extra);
  });

  bot.command("review", async (context) => {
    if (!context.from) {
      return;
    }

    const user = await upsertTelegramContextUser(context.from);
    const dueWords = await prisma.wordProgress.count({
      where: {
        userId: user.id,
        OR: [{ nextReview: null }, { nextReview: { lte: new Date() } }],
      },
    });

    if (dueWords === 0) {
      await context.reply("Пока нет слов для повторения. Сначала добавь несколько слов в мини-приложении.");
      return;
    }

    const reply = buildMiniAppReply(
      "Открыть повторение",
      `Пора повторить слова. Сейчас доступно ${dueWords} шт.`,
    );
    await context.reply(reply.text, reply.extra);
  });

  bot.command("stats", async (context) => {
    if (!context.from) {
      return;
    }

    const user = await upsertTelegramContextUser(context.from);
    const stats = await getDetailedStats(user.id);
    const reply = buildMiniAppReply(
      "Открыть статистику",
      [
        `Всего слов: ${stats.overview.totalWords}`,
        `Готово к повторению: ${stats.overview.dueWords}`,
        `Успешность: ${stats.overview.successRate}%`,
        `Ответов: ${stats.overview.totalReviews}`,
      ].join("\n"),
    );

    await context.reply(reply.text, reply.extra);
  });

  await bot.telegram.setMyCommands([
    { command: "start", description: "Открыть приложение" },
    { command: "review", description: "Открыть слова для повторения" },
    { command: "stats", description: "Показать статистику" },
  ]);

  if (isHttpsMiniAppUrl()) {
    await bot.telegram.setChatMenuButton({
      menuButton: {
        type: "web_app",
        text: "Открыть приложение",
        web_app: { url: env.MINI_APP_URL },
      },
    });
  }

  const launchPolling = () => {
    if (!bot) {
      return;
    }

    void bot
      .launch()
      .then(() => {
        console.log("Telegram bot polling started.");
      })
      .catch((error) => {
        console.error("Telegram bot polling failed", error);

        if (launchRetryTimer) {
          clearTimeout(launchRetryTimer);
        }

        launchRetryTimer = setTimeout(() => {
          console.log("Retrying Telegram bot launch.");
          launchPolling();
        }, 5000);
      });
  };

  launchPolling();
  console.log("Telegram bot launch initiated.");

  return bot;
};

export const stopTelegramBot = () => {
  if (launchRetryTimer) {
    clearTimeout(launchRetryTimer);
    launchRetryTimer = null;
  }

  if (!bot) {
    return;
  }

  bot.stop();
  bot = null;
  console.log("Telegram bot stopped.");
};
