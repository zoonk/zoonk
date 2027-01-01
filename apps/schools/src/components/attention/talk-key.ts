import { type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";

/** A student has a row for each step, and one for what nobody decided about yet. */
export const toKey = ({ lookAgainOn, nextStep, personId }: TalkRow) =>
  [personId, nextStep ?? "", lookAgainOn ?? ""].join(":");
