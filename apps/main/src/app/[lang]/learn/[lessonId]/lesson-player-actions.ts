"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { completeLibraryLesson } from "@zoonk/core/lesson-player/complete-library-lesson";
import { libraryLessonCompletionInputSchema } from "@zoonk/core/lesson-player/completion-input-contract";
import { getLessonPictures } from "@zoonk/core/lesson-player/get-lesson-pictures";
import { type LessonPicture } from "@zoonk/core/lesson-player/playable-lesson";
import { type LessonCompletionOutcome } from "@zoonk/player/lesson/lesson-player-types";
import { safeAsync } from "@zoonk/utils/error";
import { logError } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const idSchema = uuidSchema();
const stepIdsSchema = z.array(uuidSchema()).optional();

export async function completeLibraryLessonAction({
  lessonId,
  ...rawInput
}: {
  dismissPlacementOffer?: boolean;
  lessonId: string;
  runId: string;
  skippedWritingStepIds?: string[];
  timeZone: string;
}): Promise<LessonCompletionOutcome> {
  const input = libraryLessonCompletionInputSchema.safeParse(rawInput);

  if (!input.success) {
    logRefusedInput("completeLibraryLessonAction", input.error);
    return { status: "failed" };
  }

  const { data: outcome, error } = await safeAsync(() =>
    completeLibraryLesson({ input: input.data, lessonId }),
  );

  if (error) {
    logError("[completeLibraryLessonAction] Failed to complete a lesson:", error);
    return { status: "failed" };
  }

  if (outcome.status === "completed") {
    return { completion: outcome.completion, status: "completed" };
  }

  return outcome.status === "invalid" ? { status: "incomplete" } : { status: "failed" };
}

/** Read fresh: the API's workflow draws the pictures, and this app's cached lesson doesn't have them yet. */
export async function getLessonPicturesAction(
  lessonId: string,
  stepIds?: unknown,
): Promise<LessonPicture[]> {
  const steps = stepIdsSchema.safeParse(stepIds);

  if (!idSchema.safeParse(lessonId).success || !steps.success) {
    logRefusedInput("getLessonPicturesAction", steps.error);
    return [];
  }

  const { data, error } = await safeAsync(() =>
    getLessonPictures({ lessonId, stepIds: steps.data }),
  );

  if (error) {
    logError("[getLessonPicturesAction] Failed to read a lesson's pictures:", error);
    return [];
  }

  return data;
}
