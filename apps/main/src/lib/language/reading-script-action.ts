"use server";

import { readingScriptInputSchema } from "@zoonk/core/language/reading-script/reading-script-contract";
import { setReadingScript } from "@zoonk/core/language/reading-script/set-reading-script";

/** The saved script expires the learner's reads, so the page this runs on comes back written in it. */
export async function setReadingScriptAction(
  language: unknown,
  readingScript: unknown,
): Promise<boolean> {
  const input = readingScriptInputSchema.safeParse({ readingScript });

  if (typeof language !== "string" || !input.success) {
    return false;
  }

  const result = await setReadingScript({ input: input.data, language });
  return result.status === "saved";
}
