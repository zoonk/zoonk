import { sleep } from "workflow";
import { repeatUntil } from "../../_shared/repeat-until";
import { waitForRun } from "../../_shared/run-token";
import { holdAnswerWorkStep } from "../steps/hold-steps";
import { underHold } from "../under-hold";
import { startAnswer } from "./start-answer";
import { countUnreadDocumentsStep, findCourseTargetStep } from "./steps/answer-steps";

const READING_POLL = "5s";
/** A little longer than a document is waited for, so only a bug reaches it. */
const MAX_READING_POLLS = 150;

/**
 * Writes a course its company asked for. What it just added for the course is read first, since the
 * lessons are named once. The follow-up that starts this placed the hold already, so asking again
 * only finds it.
 */
export async function answerForCompany(courseId: string): Promise<void> {
  const [payer, target] = await Promise.all([
    holdAnswerWorkStep(courseId),
    findCourseTargetStep(courseId),
  ]);

  if (payer.status === "waiting") {
    return;
  }

  const { holdId } = payer;

  await underHold(holdId, async (onMade) => {
    if (!target) {
      return;
    }

    await repeatUntil({
      done: (unread) => unread === 0,
      run: () => countUnreadDocumentsStep(courseId),
      times: MAX_READING_POLLS,
      wait: () => sleep(READING_POLL),
    });

    const runId = await startAnswer({ analytics: holdId ? { holdId } : undefined, target });

    if (await waitForRun(runId)) {
      onMade();
    }
  });
}
