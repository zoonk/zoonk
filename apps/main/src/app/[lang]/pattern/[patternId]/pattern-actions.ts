"use server";

import { dismissMistakePattern } from "@zoonk/core/language/patterns/dismiss-mistake-pattern";
import { mistakePatternPracticeInputSchema } from "@zoonk/core/language/patterns/pattern-contract";
import { practiceMistakePattern } from "@zoonk/core/language/patterns/practice-mistake-pattern";
import { type PatternPracticeResult } from "@zoonk/learn/language/pattern/language-pattern-screen";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";

export async function practicePatternAction(
  patternId: string,
  input: { answers: string[]; requestId: string; timeZone: string },
): Promise<PatternPracticeResult | null> {
  const parsed = mistakePatternPracticeInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("practicePatternAction", parsed.error);
    return null;
  }

  const { data, error } = await safeAsync(() =>
    practiceMistakePattern({ input: parsed.data, patternId }),
  );

  if (error) {
    reportFailure("Failed to save a pattern drill", { error, key: "practicePatternAction" });
    return null;
  }

  return data.status === "ready" ? data.result : null;
}

export async function dismissPatternAction(patternId: string): Promise<void> {
  const { error } = await safeAsync(() => dismissMistakePattern(patternId));

  if (error) {
    reportFailure("Failed to dismiss a pattern", { error, key: "dismissPatternAction" });
  }
}
