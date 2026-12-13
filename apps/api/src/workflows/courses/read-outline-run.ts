import { type OutlineRun } from "@zoonk/core/lookahead/outline-run";
import { findActiveRun } from "../_shared/find-active-run";
import { getCourseOutlineToken, getPreparationToken } from "./outline-tokens";

export async function isOutlining(input: OutlineRun): Promise<boolean> {
  const { courseId, lessonsAskedAt, runId } = input;

  if (courseId && (await findActiveRun({ runId, token: getCourseOutlineToken(courseId) }))) {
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
