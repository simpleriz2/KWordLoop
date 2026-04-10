import crypto from "crypto";

import { env } from "../config/env";
import { HttpError } from "./errors";

type TelegramMiniAppUser = {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
};

type TelegramInitData = {
  auth_date?: string;
  user?: TelegramMiniAppUser;
};

const MAX_INIT_DATA_AGE_SECONDS = 60 * 60 * 24;

export const validateTelegramInitData = (initData: string): TelegramMiniAppUser => {
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw new HttpError(500, "Telegram bot token is not configured on the server.");
  }

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");

  if (!hash) {
    throw new HttpError(401, "Telegram init data hash is missing.");
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== "hash")
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = crypto.createHmac("sha256", "WebAppData").update(env.TELEGRAM_BOT_TOKEN).digest();
  const expectedHash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

  const actualHashBuffer = Buffer.from(hash, "hex");
  const expectedHashBuffer = Buffer.from(expectedHash, "hex");

  if (
    actualHashBuffer.length !== expectedHashBuffer.length ||
    !crypto.timingSafeEqual(actualHashBuffer, expectedHashBuffer)
  ) {
    throw new HttpError(401, "Telegram init data signature is invalid.");
  }

  const authDate = Number(params.get("auth_date") ?? 0);

  if (!Number.isFinite(authDate) || authDate <= 0) {
    throw new HttpError(401, "Telegram init data auth_date is invalid.");
  }

  const ageSeconds = Math.floor(Date.now() / 1000) - authDate;

  if (ageSeconds > MAX_INIT_DATA_AGE_SECONDS) {
    throw new HttpError(401, "Telegram init data has expired.");
  }

  const payload: TelegramInitData = {
    auth_date: params.get("auth_date") ?? undefined,
    user: params.get("user") ? (JSON.parse(params.get("user")!) as TelegramMiniAppUser) : undefined,
  };

  if (!payload.user?.id) {
    throw new HttpError(401, "Telegram init data user payload is missing.");
  }

  return payload.user;
};
