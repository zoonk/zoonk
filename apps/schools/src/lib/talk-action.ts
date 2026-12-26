"use server";

import { askToTalk, askToTalkSchema } from "@zoonk/core/schools/plans/ask-to-talk";
import { isBot } from "@zoonk/utils/bot";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { checkBotId } from "botid/server";
import { type z } from "zod";

export type TalkRequest = z.input<typeof askToTalkSchema>;

/** True once it waits for our team. A bot is told the same. */
export async function askToTalkAction(request: Unchecked<TalkRequest>): Promise<boolean> {
  const parsed = askToTalkSchema.safeParse(request);

  if (!parsed.success) {
    return false;
  }

  if (await isBot(checkBotId)) {
    logWarning("BotID blocked a school's request to talk");
    return true;
  }

  const { error } = await safeAsync(() => askToTalk(parsed.data));

  if (error) {
    reportFailure("A school's request to talk wasn't saved", { error });
  }

  return !error;
}
