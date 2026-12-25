"use server";

import { completeLibraryLesson } from "@zoonk/core/lesson-player/complete-library-lesson";
import { libraryLessonCompletionInputSchema } from "@zoonk/core/lesson-player/completion-input-contract";
import { getLessonPictures } from "@zoonk/core/lesson-player/get-lesson-pictures";
import { getPlayableLibraryLesson } from "@zoonk/core/lesson-player/get-playable-library-lesson";
import { type LessonPicture } from "@zoonk/core/lesson-player/playable-lesson";
import { type LessonCompletionOutcome } from "@zoonk/player/lesson/lesson-player-types";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getRequestLocale } from "../i18n/locale";
import { redirect } from "../i18n/navigation";
import { STUDY_SESSION_PARAM } from "../lib/lessons/lesson-player-params";
import { logRefusedInput } from "../lib/refused-input";

const completionSchema = libraryLessonCompletionInputSchema.extend({
  lessonId: uuidSchema(),
  supportsTimelineDates: z.literal(true).optional(),
});

const stepIdsSchema = z.array(uuidSchema()).optional();

export async function completeLibraryLessonAction(
  input: Unchecked<{
    dismissPlacementOffer?: boolean;
    lessonId: string;
    runId: string;
    skippedWritingStepIds?: string[];
    supportsTimelineDates?: true;
    timeZone: string;
  }>,
): Promise<LessonCompletionOutcome> {
  const parsed = completionSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("completeLibraryLessonAction", parsed.error);
    return { status: "failed" };
  }

  const { lessonId, supportsTimelineDates, ...completion } = parsed.data;

  const { data: outcome, error } = await safeAsync(() =>
    completeLibraryLesson({ input: completion, lessonId }),
  );

  if (error) {
    reportFailure("Failed to complete a lesson", { error, key: "completeLibraryLessonAction" });
    return { status: "failed" };
  }

  if (outcome.status === "completed") {
    return { completion: outcome.completion, status: "completed" };
  }

  // An open tab from before dated answers would send the same refused order on every retry.
  if (outcome.status === "invalid" && outcome.missingTimeline && !supportsTimelineDates) {
    const { sessionId } = outcome.missingTimeline;

    redirect({
      href: {
        pathname: `/learn/${lessonId}`,
        query: sessionId ? { [STUDY_SESSION_PARAM]: sessionId } : {},
      },
      locale: await getRequestLocale(),
    });
  }

  return outcome.status === "invalid" ? { status: "incomplete" } : { status: "failed" };
}

/** Read fresh: the API's workflow draws the pictures, and this app's cached lesson doesn't have them yet. */
export async function getLessonFiguresAction(lessonId: Unchecked<string>) {
  if (!isUuid(lessonId)) {
    return null;
  }

  const result = await getPlayableLibraryLesson({ lessonId });

  if (result?.status !== "ready") {
    return null;
  }

  const { appliedFigures, pendingChangeId } = result.lesson;
  return { appliedFigures, pendingChangeId };
}

export async function getLessonPicturesAction(
  lessonId: Unchecked<string>,
  stepIds?: unknown,
): Promise<LessonPicture[]> {
  const steps = stepIdsSchema.safeParse(stepIds);

  if (!isUuid(lessonId) || !steps.success) {
    await logRefusedInput("getLessonPicturesAction", steps.error);
    return [];
  }

  const { data, error } = await safeAsync(() =>
    getLessonPictures({ lessonId, stepIds: steps.data }),
  );

  if (error) {
    reportFailure("Failed to read a lesson's pictures", { error, key: "getLessonPicturesAction" });
    return [];
  }

  return data;
}
