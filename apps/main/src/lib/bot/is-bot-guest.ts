import "server-only";
import { getSession } from "@zoonk/core/users/get-session";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { checkBotId } from "botid/server";

/**
 * For a Server Action that starts work a guest spends on: true when BotID judged the caller a bot.
 * A learner with an account spends their own allowance, so only callers without one are checked.
 * BotID answers only on Vercel; elsewhere, and when it can't answer, the caller is a person, so a
 * check that fails never blocks one.
 */
export async function isBotGuest(): Promise<boolean> {
  if (!process.env.VERCEL) {
    return false;
  }

  const session = await getSession();

  if (session && !session.user.isAnonymous) {
    return false;
  }

  const { data, error } = await safeAsync(() => checkBotId());

  if (error) {
    logWarning("[isBotGuest] BotID couldn't check the caller:", error);
    return false;
  }

  return data.isBot;
}
