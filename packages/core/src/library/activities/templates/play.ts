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

    const played = answer.parts.map((part) => part.key);
    const isOwn = played.every((key) => parts.some((part) => part.key === key));
    const valid = isOwn && new Set(played).size === played.length;

    return {
      complete: valid && played.length === parts.length,
      readings: { kind: "play" as const, listened: answer.listened, parts: answer.parts },
      valid,
    };
  },
  requiresPractice: true,
  writtenBy: "code",
});
