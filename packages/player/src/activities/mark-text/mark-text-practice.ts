import { readMarks } from "@zoonk/core/library/activities/excerpt-passages";
import { type ActivityPractice } from "../_utils/define-activity-renderer";

export const practice: ActivityPractice<"markText"> = {
  distance: ({ fields }, answer) => {
    const { missed, wrong } = readMarks(
      fields,
      answer?.kind === "selection" ? answer.ids : [],
    ).readings;

    return missed.length + wrong.length;
  },
};
