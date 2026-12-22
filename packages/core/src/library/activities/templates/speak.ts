import { z } from "zod";
import { optionTextSchema, promptSchema } from "../../steps/contract/content-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { issue } from "./_utils/template-helpers";

export const speakTemplate = defineActivityTemplate({
  checks: ["explore"],
  deferrable: true,
  description:
    "Only when speaking to people is the skill. Address an audience in up to 30 seconds. Explore accepts a few spoken words and explains a passage from the transcript. Never for pronunciation, delivery or explaining another skill.",
  fields: z.strictObject({ sample: optionTextSchema, situation: promptSchema }),
  id: "speak",
  needsData: false,
  presentation: {
    exercise:
      "One situation and a 30-second recorder. The learner can leave the practice open before microphone permission.",
    result:
      "The take, transcript and a passage explained from the lesson. Only if feedback fails, a hidden example and its explanation.",
  },
  readAnswer: (_, answer) => {
    const text = answer.kind === "assignment" ? (answer.pairs.transcript?.trim() ?? "") : "";
    const complete = /[\p{L}\p{N}]/u.test(text);

    return {
      answerText: text,
      complete,
      readings: { kind: "speak" as const, transcript: text },
      valid: complete,
    };
  },
  requiresPractice: true,
  verifyCheck: ({ fields, practice, prompt }) =>
    !practice ||
    [
      prompt,
      fields.situation,
      practice.bridge.text,
      practice.bridge.title,
      ...practice.hints.map((hint) => hint.text),
    ].some((text) => text?.includes(fields.sample))
      ? [
          issue(
            "inconsistentFields",
            "fields.sample",
            "Use a practice and keep its spoken example hidden until the result.",
          ),
        ]
      : [],
});
