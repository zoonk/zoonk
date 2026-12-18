import { readLessonScreen } from "../library/quality/lesson-cold-read-check";
import { reviewLesson } from "../library/quality/lesson-quality-gate";
import {
  type PublishedDraftOutcome,
  type PublishedLessonOutcome,
  checkPublishedDraft,
  fixPublishedDraft,
  preparePublishedReview,
  recheckPublishedDraft,
  stagePublishedDraft,
} from "../library/quality/published-lesson-check";

export async function reviewDraft(input: Parameters<typeof preparePublishedReview>[0]) {
  const plan = await preparePublishedReview(input);

  if (!plan) {
    return null;
  }

  const [reviewer, reads] = await Promise.all([
    reviewLesson(plan.reviewer),
    Promise.all(plan.reads.map((read) => readLessonScreen(read))),
  ]);

  return { code: plan.code, reads, reviewer };
}

export async function checkDraft(outcome: PublishedDraftOutcome) {
  if (outcome.status !== "drafted") {
    return outcome;
  }

  const { state } = outcome;
  const review = await reviewDraft({ fixed: false, state });
  return review ? checkPublishedDraft({ review, state }) : { status: "replaced" as const };
}

export async function settlePublishedDraft(
  outcome: PublishedDraftOutcome,
): Promise<PublishedLessonOutcome> {
  const checked = await checkDraft(outcome);

  if (checked.status === "checked") {
    return stagePublishedDraft(checked);
  }

  if (checked.status !== "needsFix") {
    return checked;
  }

  const fixed = await fixPublishedDraft({ first: checked.first, state: checked.state });

  if (fixed.status === "passed") {
    return fixed;
  }

  const review = fixed.before ? await reviewDraft({ fixed: true, state: fixed.state }) : null;

  const rechecked = await recheckPublishedDraft({
    before: fixed.before,
    flaggedScreens: fixed.flaggedScreens,
    review,
    state: fixed.state,
  });

  return rechecked.status === "checked" ? stagePublishedDraft(rechecked) : rechecked;
}
