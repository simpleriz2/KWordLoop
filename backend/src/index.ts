import { createApp } from "./app";
import { startTelegramBot, stopTelegramBot } from "./bot/telegram";
import { env } from "./config/env";
import { prisma } from "./services/prisma";
import { startReminderService, stopReminderService } from "./services/reminders";

const app = createApp();
const server = app.listen(env.PORT, () => {
  console.log(`Backend listening on http://localhost:${env.PORT}`);
});

server.on("error", (error) => {
  console.error("Failed to start backend server", error);
  process.exit(1);
});

void (async () => {
  try {
    const bot = await startTelegramBot();
    startReminderService(bot);
  } catch (error) {
    console.error("Telegram bot failed to start", error);
  }
})();

const shutdown = async (signal: string) => {
  console.log(`Received ${signal}, shutting down.`);

  stopReminderService();
  stopTelegramBot();
  await prisma.$disconnect();

  server.close((error) => {
    if (error) {
      console.error("Failed to stop HTTP server cleanly", error);
      process.exit(1);
    }

    process.exit(0);
  });
};

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
