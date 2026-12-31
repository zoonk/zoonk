import { sleep } from "workflow";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { repeatUntil } from "../_shared/repeat-until";
import { claimCourseOutlineStep } from "./steps/course-outline-steps";

const BUSY_WAIT = "15s";

/**
 * `waited` says the course may have changed since the caller planned its bands. Workflow code only.
 */
export async function claimCourseWhenFree({
  courseId,
  tries,
  wait = BUSY_WAIT,
  workflowRunId,
}: {
  courseId: string;
  tries: number;
  /** Between tries. */
  wait?: "2s" | typeof BUSY_WAIT;
  workflowRunId: string;
}): Promise<{ claimed: boolean; waited: boolean }> {
  const first = await deliverCourseContent(claimCourseOutlineStep({ courseId, workflowRunId }));

  if (first === "claimed") {
    return { claimed: true, waited: false };
  }

  const claim = await repeatUntil({
    done: (result) => result === "claimed",
    run: async () => {
      await sleep(wait);
      return deliverCourseContent(claimCourseOutlineStep({ courseId, workflowRunId }));
    },
    times: tries,
  });

  return { claimed: claim === "claimed", waited: true };
}
