import { readWriting } from "@zoonk/core/library/activities/templates/short-writing";
import { type ActivityPractice } from "../_utils/define-activity-renderer";

export const practice: ActivityPractice<"shortWriting"> = {
  distance: ({ fields }, answer) => readWriting(fields, answer).remaining,
  // Feedback on the learner's own words is in the bar, so the lesson's general point would only add to it.
  result: (_, readings) =>
    readings?.kind === "shortWriting" && readings.feedback ? { feedback: () => null } : undefined,
};
