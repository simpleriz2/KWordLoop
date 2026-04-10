import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const optionalString = z.preprocess((value) => {
  if (typeof value !== "string") {
    return value;
  }

  const trimmedValue = value.trim();
  return trimmedValue === "" ? undefined : trimmedValue;
}, z.string().min(1).optional());

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  CORS_ORIGIN: z.string().default("http://localhost:8080"),
  MINI_APP_URL: z.string().url().default("http://localhost:8080"),
  TELEGRAM_BOT_TOKEN: optionalString,
  REMINDER_INTERVAL_MS: z.coerce.number().int().positive().default(300000),
  REMINDER_COOLDOWN_MINUTES: z.coerce.number().int().positive().default(720),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid backend environment variables", parsedEnv.error.flatten().fieldErrors);
  throw new Error("Backend environment validation failed");
}

export const env = parsedEnv.data;
