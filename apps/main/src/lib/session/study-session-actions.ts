"use server";

import { respondToMemoryInsight } from "@zoonk/core/memory/insights/respond-to-memory-insight";
import {
  type MemoryInsightAnswerInput,
  type MemoryInsightView,
  memoryInsightAnswerSchema,
} from "@zoonk/core/memory/memory-contract";
import { serializeStudyBlockCompletion } from "@zoonk/core/sessions/completion-contract";
import { finishStudyBlock } from "@zoonk/core/sessions/finish-study-block";
import { openStudyBlock } from "@zoonk/core/sessions/open-block";
import {
  type OpenStudyBlockInput,
  type StudyBlockOpening,
  openStudyBlockInputSchema,
} from "@zoonk/core/sessions/open-block-contract";
import { saveDayForMission } from "@zoonk/core/sessions/save-day-for-mission";
import { type StudyFinishOutcome } from "@zoonk/learn/session/session-types";
import { safeAsync } from "@zoonk/utils/error";
import { logError } from "@zoonk/utils/logger";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const blockInputSchema = z.object({
  blockId: uuidSchema(),
  sessionId: uuidSchema(),
  timeZone: z.string().refine(isValidTimeZone),
});

const missionDayInputSchema = z.object({
  goalId: uuidSchema(),
  timeZone: z.string().refine(isValidTimeZone),
});

type BlockInput = z.infer<typeof blockInputSchema>;

export async function openStudyBlockAction(
  input: OpenStudyBlockInput,
): Promise<StudyBlockOpening | null> {
  const parsed = openStudyBlockInputSchema.safeParse(input);

  if (!parsed.success) {
    return null;
  }

  const { data: result, error } = await safeAsync(() =>
    openStudyBlock({ ...parsed.data, showsMapReview: true }),
  );

  if (error) {
    logError("[openStudyBlockAction] Failed to open a block:", error);
    return null;
  }

  return result.status === "ready" ? result.opening : null;
}

/**
 * The tap never waits for it: a navigation takes over from a Server Action still on its way, whose
 * request still runs, and the activity saves the day itself when this didn't get through.
 */
export async function saveMissionDayAction(
  input: z.infer<typeof missionDayInputSchema>,
): Promise<void> {
  const parsed = missionDayInputSchema.safeParse(input);

  if (!parsed.success) {
    return;
  }

  const { error } = await safeAsync(() => saveDayForMission(parsed.data));

  if (error) {
    logError("[saveMissionDayAction] Failed to save the mission's day:", error);
  }
}

export async function finishStudyBlockAction(input: BlockInput): Promise<StudyFinishOutcome> {
  const parsed = blockInputSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "failed" };
  }

  const { blockId, sessionId, timeZone } = parsed.data;

  const { data: result, error } = await safeAsync(() =>
    finishStudyBlock({ blockId, input: { timeZone }, sessionId, showsMapReview: true }),
  );

  if (error) {
    logError("[finishStudyBlockAction] Failed to finish a block:", error);
    return { status: "failed" };
  }

  if (result.status !== "ready") {
    return { status: "failed" };
  }

  return { moment: serializeStudyBlockCompletion(result.completion), status: "finished" };
}

const insightAnswerSchema = memoryInsightAnswerSchema.extend({ insightId: uuidSchema() });

export async function answerMemoryInsightAction(
  input: MemoryInsightAnswerInput & { insightId: string },
): Promise<MemoryInsightView | null> {
  const parsed = insightAnswerSchema.safeParse(input);

  if (!parsed.success) {
    return null;
  }

  const { data: result, error } = await safeAsync(() =>
    respondToMemoryInsight({
      input: { quote: parsed.data.quote, status: parsed.data.status },
      insightId: parsed.data.insightId,
    }),
  );

  if (error) {
    logError("[answerMemoryInsightAction] Failed to answer an insight:", error);
    return null;
  }

  return result.status === "updated" ? result.insight : null;
}
