"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { readBlockStop } from "@/lib/session/read-stop-skip";
import { startStopAction } from "@/lib/session/stop-actions";
import { playedSetSchema } from "@zoonk/core/library/instruments/play-contract";
import { respondToMemoryInsight } from "@zoonk/core/memory/insights/respond-to-memory-insight";
import {
  type MemoryInsightAnswerInput,
  type MemoryInsightView,
  memoryInsightAnswerSchema,
} from "@zoonk/core/memory/memory-contract";
import { type StudyBlockOpening } from "@zoonk/core/sessions/block-opening-contract";
import { serializeStudyBlockCompletion } from "@zoonk/core/sessions/completion-contract";
import { finishStudyBlock } from "@zoonk/core/sessions/finish-study-block";
import { type StudyFinishOutcome } from "@zoonk/learn/session/session-types";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const blockInputSchema = z.object({
  blockId: uuidSchema(),
  sessionId: uuidSchema(),
  timeZone: z.string().refine(isValidTimeZone),
});

const blockStopInputSchema = blockInputSchema.omit({ sessionId: true });

const finishInputSchema = blockInputSchema.extend({ played: playedSetSchema.optional() });

type FinishInput = z.infer<typeof finishInputSchema>;

/**
 * Opens the stop that holds a block a buddy answer links, as a tap on that stop does. Null once no
 * stop of the open goal holds it, or when it didn't start.
 */
export async function openBlockStopAction(input: {
  blockId: string;
  timeZone: string;
}): Promise<StudyBlockOpening | null> {
  const parsed = blockStopInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("saveMissionDayAction", parsed.error);
    return null;
  }

  const { data: started, error } = await safeAsync(async () => {
    const shown = await readBlockStop(parsed.data.blockId);

    return shown
      ? startStopAction({
          goalId: shown.goalId,
          stopKey: shown.stop.key,
          timeZone: parsed.data.timeZone,
        })
      : null;
  });

  if (error) {
    reportFailure("Failed to open a block", { error, key: "openBlockStopAction" });
    return null;
  }

  return started?.status === "started" ? started.opening : null;
}

export async function finishStudyBlockAction(input: FinishInput): Promise<StudyFinishOutcome> {
  const parsed = finishInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("finishStudyBlockAction", parsed.error);
    return { status: "failed" };
  }

  const { blockId, played, sessionId, timeZone } = parsed.data;

  const { data: result, error } = await safeAsync(() =>
    finishStudyBlock({ blockId, input: { played, timeZone }, sessionId, showsMapReview: true }),
  );

  if (error) {
    reportFailure("Failed to finish a block", { error, key: "finishStudyBlockAction" });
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
    await logRefusedInput("answerMemoryInsightAction", parsed.error);
    return null;
  }

  const { data: result, error } = await safeAsync(() =>
    respondToMemoryInsight({
      input: { status: parsed.data.status },
      insightId: parsed.data.insightId,
    }),
  );

  if (error) {
    reportFailure("Failed to answer a memory insight", { error, key: "answerMemoryInsightAction" });
    return null;
  }

  return result.status === "updated" ? result.insight : null;
}
