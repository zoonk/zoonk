"use server";

import {
  askToTalk,
  askToTalkSchema,
  writeToUs,
  writeToUsSchema,
} from "@zoonk/core/schools/plans/ask-to-talk";
import { isBot } from "@zoonk/utils/bot";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { checkBotId } from "botid/server";
import { type z } from "zod";

/** True once our team has it. A bot is told the same. */
async function send<Schema extends z.ZodType>({
  request,
  schema,
  to,
}: {
  request: unknown;
  schema: Schema;
  to: (input: z.output<Schema>) => Promise<void>;
}): Promise<boolean> {
  const parsed = schema.safeParse(request);

  if (!parsed.success) {
    return false;
  }

  if (await isBot(checkBotId)) {
    logWarning("BotID blocked a message to the schools team");
    return true;
  }

  const { error } = await safeAsync(() => to(parsed.data));

  if (error) {
    reportFailure("A message to the schools team didn't reach us", { error });
  }

  return !error;
}

/** What a public form sends: each field by its name, as it was typed. */
export type SiteFormAction = (typed: Record<string, string>) => Promise<boolean>;

export async function askToTalkAction(typed: Unchecked<Record<string, string>>): Promise<boolean> {
  return send({ request: typed, schema: askToTalkSchema, to: askToTalk });
}

export async function writeToUsAction(typed: Unchecked<Record<string, string>>): Promise<boolean> {
  return send({ request: typed, schema: writeToUsSchema, to: writeToUs });
}
