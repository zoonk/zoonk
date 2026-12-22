"use server";

import { acknowledgeMistakeIdeas } from "@zoonk/core/mistakes/acknowledge-mistake-ideas";
import {
  mistakeIdeasInputSchema,
  mistakePracticeFinishInputSchema,
  mistakePracticeInputSchema,
} from "@zoonk/core/mistakes/contract";
import { finishMistakePractice } from "@zoonk/core/mistakes/finish-mistake-practice";
import { getMistakePractice } from "@zoonk/core/mistakes/get-mistake-practice";
import {
  type MistakePracticeSummary,
  type PracticeBatch,
} from "@zoonk/learn/mistakes/mistake-practice-run";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** "Practice again": a fresh batch in the run's own scope, with every format as the page asks. */
export async function loadMistakePracticeAction(input: unknown): Promise<PracticeBatch | null> {
  const parsed = mistakePracticeInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("loadMistakePracticeAction", parsed.error);
    return null;
  }

  const result = await getMistakePractice({
    ...parsed.data,
    includeAllFormats: true,
    resumePractice: true,
  });

  if (result.status !== "ready") {
    return null;
  }

  const { practice, progress, roundId } = result;
  return { practice, progress, roundId };
}

export async function acknowledgeMistakeIdeasAction(input: unknown) {
  const parsed = mistakeIdeasInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("acknowledgeMistakeIdeasAction", parsed.error);
    return null;
  }

  return acknowledgeMistakeIdeas(parsed.data);
}

export async function finishMistakePracticeAction(
  input: unknown,
): Promise<MistakePracticeSummary | "stale" | null> {
  const parsed = mistakePracticeFinishInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("finishMistakePracticeAction", parsed.error);
    return null;
  }

  const result = await finishMistakePractice(parsed.data);

  if (result.status === "invalid" || result.status === "notFound") {
    return "stale";
  }

  return result.status === "ready" ? result.result : null;
}
