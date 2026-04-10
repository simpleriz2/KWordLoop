import type { ClientIdentity } from "../types";
import { getTelegramInitData, getTelegramUser } from "./telegram";

const DEV_TELEGRAM_ID_KEY = "kwordloop.dev-telegram-id";
const DEV_USERNAME_KEY = "kwordloop.dev-username";

const generateDevTelegramId = () => {
  return String(7000000000 + Math.floor(Math.random() * 1000000000));
};

export const getClientIdentity = (): ClientIdentity => {
  const telegramUser = getTelegramUser();

  if (telegramUser) {
    const displayName = telegramUser.first_name || telegramUser.username || "Telegram User";
    const initData = getTelegramInitData();

    return {
      telegramId: String(telegramUser.id),
      username: telegramUser.username ?? displayName,
      displayName,
      initData: initData || undefined,
      platform: "telegram",
    };
  }

  let telegramId = window.localStorage.getItem(DEV_TELEGRAM_ID_KEY);

  if (!telegramId) {
    telegramId = generateDevTelegramId();
    window.localStorage.setItem(DEV_TELEGRAM_ID_KEY, telegramId);
  }

  let username = window.localStorage.getItem(DEV_USERNAME_KEY);

  if (!username) {
    username = "Browser Learner";
    window.localStorage.setItem(DEV_USERNAME_KEY, username);
  }

  return {
    telegramId,
    username,
    displayName: username,
    platform: "browser",
  };
};
