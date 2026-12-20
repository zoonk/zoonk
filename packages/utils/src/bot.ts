import { safeAsync } from "./error";
import { logWarning } from "./logger";

/** BotID can answer only on Vercel. A failed check never blocks a person. */
export async function isBot(check: () => Promise<{ isBot: boolean }>): Promise<boolean> {
  if (!process.env.VERCEL) {
    return false;
  }

  const { data, error } = await safeAsync(check);

  if (error) {
    logWarning("BotID couldn't check the caller", error);
    return false;
  }

  return data.isBot;
}
