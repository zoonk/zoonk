"use server";

import {
  readingScriptInputSchema,
  readingScriptLanguageSchema,
} from "@zoonk/core/language/reading-script/reading-script-contract";
import { setReadingScript } from "@zoonk/core/language/reading-script/set-reading-script";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** The saved script expires the learner's reads, so the page this runs on comes back written in it. */
export async function setReadingScriptAction(
  language: unknown,
  readingScript: unknown,
): Promise<boolean> {
  const input = readingScriptInputSchema.safeParse({ readingScript });
  const sent = readingScriptLanguageSchema.safeParse(language);

  if (!sent.success || !input.success) {
    await logRefusedInput("setReadingScriptAction", sent.error ?? input.error);
    return false;
  }

  const result = await setReadingScript({ input: input.data, language: sent.data });
  return result.status === "saved";
}
