import { isDeepStrictEqual } from "node:util";
import { type OutlineRun } from "@zoonk/core/lookahead/outline-run";
import { safeAsync } from "@zoonk/utils/error";
import { getHookByToken } from "workflow/api";
import { HookNotFoundError } from "workflow/errors";
import { findActiveRun } from "../_shared/find-active-run";
import { isRunActive } from "../_shared/run-activity";
import { WRITTEN_AHEAD, getCourseOutlineToken, getPreparationToken } from "./outline-tokens";

/** A level written ahead of everyone never hides a learner's button to ask for their own lessons. */
async function isWritingForPlan({ courseId, runId }: { courseId: string; runId: string | null }) {
  const token = getCourseOutlineToken(courseId);

  if (!(await findActiveRun({ runId, token }))) {
    return false;
  }

  const { data: metadata, error } = await safeAsync(async () => {
    const holder = await getHookByToken(token);
    return holder.metadata;
  });

  if (error && !HookNotFoundError.is(error)) {
    throw error;
  }

  return !isDeepStrictEqual(metadata, WRITTEN_AHEAD);
}

export async function isOutlining(input: OutlineRun): Promise<boolean> {
  const { courseId, lessonsAskedAt, runId } = input;

  const active = courseId
    ? await isWritingForPlan({ courseId, runId })
    : runId !== null && (await isRunActive(runId));

  if (active) {
    return true;
  }

  if (lessonsAskedAt === null) {
    return false;
  }

  if (await findActiveRun({ runId: null, token: getPreparationToken(input) })) {
    return true;
  }

  return (
    courseId !== null &&
    (await findActiveRun({ runId: null, token: getPreparationToken(input, courseId) })) !== null
  );
}
