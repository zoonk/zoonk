"use server";

import { playedSetSchema } from "@zoonk/core/library/instruments/play-contract";
import { type StudyBlockOpening } from "@zoonk/core/sessions/block-opening-contract";
import { serializeStudyBlockCompletion } from "@zoonk/core/sessions/completion-contract";
import { finishStudyBlock } from "@zoonk/core/sessions/finish-study-block";
import { type StudyFinishOutcome } from "@zoonk/learn/session/session-types";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { logRefusedInput } from "../refused-input";
import { readBlockStop } from "./read-stop-skip";
import { startStopAction } from "./stop-actions";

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
export async function openBlockStopAction(
  input: Unchecked<{ blockId: string; timeZone: string }>,
): Promise<StudyBlockOpening | null> {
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

export async function finishStudyBlockAction(
  input: Unchecked<FinishInput>,
): Promise<StudyFinishOutcome> {
  const parsed = finishInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("finishStudyBlockAction", parsed.error);
    return { status: "failed" };
  }

  const { blockId, played, sessionId, timeZone } = parsed.data;

  const { data: result, error } = await safeAsync(() =>
    finishStudyBlock({ blockId, input: { played, timeZone }, sessionId }),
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
