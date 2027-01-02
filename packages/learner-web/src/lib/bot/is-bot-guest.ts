import "server-only";
import { requestSiteHost } from "@zoonk/core/brands/sites/request";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { isBot } from "@zoonk/utils/bot";
import { checkBotId } from "botid/server";
import { headers } from "next/headers";

/**
 * For a Server Action that starts work a guest spends on: true when BotID judged the caller a bot.
 * Only a company's site asks, since its guests spend that company's small day. On zoonk.com a guest
 * is never asked: the API starts the same work without BotID, and BotID has refused real learners
 * behind company proxies, so their own limits and the day all guests share hold the spend.
 * A learner with an account spends their own allowance, so only callers without one are checked.
 * BotID answers only on Vercel; elsewhere, and when it can't answer, the caller is a person, so a
 * check that fails never blocks one.
 */
export async function isBotGuest(): Promise<boolean> {
  if (!process.env.VERCEL) {
    return false;
  }

  if (requestSiteHost(await headers()) === null) {
    return false;
  }

  const session = await getLearnerSession();

  if (session && !session.user.isAnonymous) {
    return false;
  }

  return isBot(checkBotId);
}
