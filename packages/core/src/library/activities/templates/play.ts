import { playFieldsSchema } from "../../instruments/play-contract";
import { defineActivityTemplate } from "../define-activity-template";

export const playTemplate = defineActivityTemplate({
  checks: ["explore"],
  description:
    "A set played on a real instrument while the device listens. Each part is a few notes or chords in order, waiting for the learner or keeping the beat.",
  fields: playFieldsSchema,
  id: "play",
  needsData: false,
  presentation: {
    exercise: "Where the hands go for each step, and the steps coming next.",
    result: "The set as it was played.",
  },
  readAnswer: ({ parts }, answer) => {
    if (answer.kind !== "played") {
      return null;
    }

    const isOwn = answer.parts.every(({ key, marks }) =>
      parts.some((part) => part.key === key && marks.length === part.steps.length * part.times),
    );

    const valid = isOwn && new Set(answer.parts.map(({ key }) => key)).size === answer.parts.length;

    return { complete: valid && answer.parts.length === parts.length, valid };
  },
  requiresPractice: true,
  writtenBy: "code",
});
