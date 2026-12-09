"use server";

import { postAsLearner } from "@/lib/api/learner-api";
import { logRefusedInput } from "@/lib/refused-input";
import { respondToMemoryInsight } from "@zoonk/core/memory/insights/respond-to-memory-insight";
import {
  type MemoryInsightAnswerInput,
  type MemoryInsightView,
  memoryInsightAnswerSchema,
} from "@zoonk/core/memory/memory-contract";
import { addExtraStudyBlock } from "@zoonk/core/sessions/add-extra-study-block";
import { catchUpToday } from "@zoonk/core/sessions/catch-up-today";
import { claimStudySessionSummaryVisit } from "@zoonk/core/sessions/claim-study-session-summary-visit";
import { serializeStudyBlockCompletion } from "@zoonk/core/sessions/completion-contract";
import { finishStudyBlock } from "@zoonk/core/sessions/finish-study-block";
import { openStudyBlock } from "@zoonk/core/sessions/open-block";
import {
  type OpenStudyBlockInput,
  type StudyBlockOpening,
  openStudyBlockInputSchema,
} from "@zoonk/core/sessions/open-block-contract";
import { saveDayForMission } from "@zoonk/core/sessions/save-day-for-mission";
import { recordStudySessionStop } from "@zoonk/core/sessions/stop-study-session";
import { studySessionSummaryVisitInputSchema } from "@zoonk/core/sessions/summary-visit-contract";
import { type StudyFinishOutcome } from "@zoonk/learn/session/session-types";
import { safeAsync } from "@zoonk/utils/error";
import { logError } from "@zoonk/utils/logger";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const sessionInputSchema = z.object({
  sessionId: uuidSchema(),
  timeZone: z.string().refine(isValidTimeZone),
});

const blockInputSchema = sessionInputSchema.extend({ blockId: uuidSchema() });

const missionDayInputSchema = z.object({
  goalId: uuidSchema(),
  timeZone: z.string().refine(isValidTimeZone),
});

type SessionInput = z.infer<typeof sessionInputSchema>;
type BlockInput = z.infer<typeof blockInputSchema>;

export async function openStudyBlockAction(
  input: OpenStudyBlockInput,
): Promise<StudyBlockOpening | null> {
  const parsed = openStudyBlockInputSchema.safeParse(input);

  if (!parsed.success) {
    logRefusedInput("openStudyBlockAction", parsed.error);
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
    logRefusedInput("saveMissionDayAction", parsed.error);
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
    logRefusedInput("finishStudyBlockAction", parsed.error);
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

export async function claimSummaryVisitAction(
  sessionId: string,
  visitId: string,
  kind: "finished" | "stopped",
): Promise<boolean | "unavailable" | null> {
  const id = uuidSchema().safeParse(sessionId);
  const input = studySessionSummaryVisitInputSchema.safeParse({ kind, visitId });

  if (!id.success || !input.success) {
    logRefusedInput("claimSummaryVisitAction", input.error);
    return null;
  }

  const result = await claimStudySessionSummaryVisit({ input: input.data, sessionId: id.data });

  if (result.status === "summaryNotReady") {
    return "unavailable";
  }

  return result.status === "ready" ? result.first : null;
}

export async function stopStudySessionAction(input: SessionInput): Promise<boolean> {
  const parsed = sessionInputSchema.safeParse(input);

  if (!parsed.success) {
    logRefusedInput("stopStudySessionAction", parsed.error);
    return false;
  }

  const { data: result, error } = await safeAsync(() =>
    recordStudySessionStop({
      input: { timeZone: parsed.data.timeZone },
      sessionId: parsed.data.sessionId,
    }),
  );

  if (error) {
    logError("[stopStudySessionAction] Failed to stop the session:", error);
    return false;
  }

  return result.status === "ready";
}

export async function addExtraStudyBlockAction(
  input: SessionInput,
): Promise<StudyBlockOpening | null> {
  const parsed = sessionInputSchema.safeParse(input);

  if (!parsed.success) {
    logRefusedInput("addExtraStudyBlockAction", parsed.error);
    return null;
  }

  const { data: opening, error } = await safeAsync(async (): Promise<StudyBlockOpening | null> => {
    const { sessionId, timeZone } = parsed.data;

    const added = await addExtraStudyBlock({
      input: { timeZone },
      sessionId,
      showsMapReview: true,
    });

    if (added.status === "unavailable" && added.reason === "dayOver") {
      return { kind: "today" };
    }

    if (added.status !== "ready") {
      return null;
    }

    if (added.block.maps) {
      return { blockId: added.block.id, kind: "session", sessionId };
    }

    const opened = await openStudyBlock({
      showsMapReview: true,
      target: { blockId: added.block.id, kind: "block" },
      timeZone,
    });

    return opened.status === "ready" ? opened.opening : null;
  });

  if (error) {
    logError("[addExtraStudyBlockAction] Failed to add extra time:", error);
    return null;
  }

  return opening;
}

export async function catchUpTodayAction(input: SessionInput): Promise<boolean> {
  const parsed = sessionInputSchema.safeParse(input);

  if (!parsed.success) {
    logRefusedInput("catchUpTodayAction", parsed.error);
    return false;
  }

  const { data: result, error } = await safeAsync(() =>
    catchUpToday({ input: { timeZone: parsed.data.timeZone }, sessionId: parsed.data.sessionId }),
  );

  if (error) {
    logError("[catchUpTodayAction] Failed to catch up today:", error);
    return false;
  }

  return result.status === "ready";
}

/** Awaits the API so the next read already says the lessons are coming. */
export async function prepareTodayLessonsAction(input: { goalId: string }): Promise<boolean> {
  const parsed = z.object({ goalId: uuidSchema() }).safeParse(input);

  if (!parsed.success) {
    return false;
  }

  const response = await postAsLearner({
    path: `/v1/goals/${encodeURIComponent(parsed.data.goalId)}/lesson-preparations`,
  });

  return response.ok;
}

const insightAnswerSchema = memoryInsightAnswerSchema.extend({ insightId: uuidSchema() });

export async function answerMemoryInsightAction(
  input: MemoryInsightAnswerInput & { insightId: string },
): Promise<MemoryInsightView | null> {
  const parsed = insightAnswerSchema.safeParse(input);

  if (!parsed.success) {
    logRefusedInput("answerMemoryInsightAction", parsed.error);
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
