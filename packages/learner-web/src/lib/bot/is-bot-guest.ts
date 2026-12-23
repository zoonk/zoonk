import "server-only";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { isBot } from "@zoonk/utils/bot";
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

  const session = await getLearnerSession();

  if (session && !session.user.isAnonymous) {
    return false;
  }

  return isBot(checkBotId);
}
