import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import {
  idSchema,
  labelSchema,
  optionTextSchema,
  promptSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { MAX_ANSWER_ITEMS } from "../answer-limits";
import { defineActivityTemplate } from "../define-activity-template";
import { passageProblem, readMarks } from "../excerpt-passages";
import { words } from "./_utils/practice-words";
import { issue } from "./_utils/template-helpers";

const EXCERPT_TARGET = 350;

const passage = z.strictObject({
  id: idSchema,
  occurrence: z
    .int()
    .positive()
    .optional()
    .describe(
      "One-based occurrence of this exact text, counting non-overlapping matches. Defaults to the first.",
    ),
  target: z
    .strictObject({
      ask: promptSchema
        .optional()
        .describe(
          "What to find, as one short question about this target alone, without its words. Every target has one.",
        ),
      reason: optionTextSchema.regex(/\S/u),
      side: labelSchema.regex(/\S/u).optional(),
    })
    .optional()
    .describe(
      "Present only on words to find. The reason explains their effect, and a shared side groups related targets.",
    ),
  text: optionTextSchema.regex(/\S/u),
});

const fields = z.strictObject({
  author: labelSchema.optional(),
  excerpt: aimForCharacters(z.string().min(1), EXCERPT_TARGET).describe(
    "Plain text including the original spacing and line breaks.",
  ),
  passages: uniqueIdsSchema(passage, { max: MAX_ANSWER_ITEMS, min: 2 }).describe(
    "Selectable words or short phrases, quoted verbatim without overlap.",
  ),
  title: labelSchema.optional(),
});

export const markTextTemplate = defineActivityTemplate({
  checks: ["interaction"],
  cueProblem: ({ fields: input, lines, prompt }) => {
    const cues = [prompt, ...lines].map((line) => ` ${words(line)} `);

    for (const { target, text } of input.passages) {
      const phrase = words(text);

      if (target && phrase && cues.some((line) => line.includes(` ${phrase} `))) {
        return "practice: Keep the words to mark out of the prompt, bridge and hints.";
      }
    }

    return null;
  },
  description:
    "Mark the exact words or short passages in one text that create an effect, change a claim or decide a case. Use when locating the evidence is the skill and one set is defensible. For open interpretations keep a question with a defensible answer. Cannot compare two sources or audit a process. Include plausible non-targets. Each target explains why its words matter. Group related targets by named side when useful.",
  expected: ({ passages }) => ({
    ids: passages.filter((item) => item.target).map((item) => item.id),
    kind: "selection",
  }),
  fields,
  id: "markText",
  needsData: false,
  presentation: {
    exercise: "Unmarked excerpt with selectable passages.",
    result: "Targets, sides and reasons.",
  },
  readAnswer: (input, answer) =>
    answer.kind === "selection" ? readMarks(input, answer.ids) : null,
  requiresPractice: true,
  verify: ({ excerpt, passages }) => {
    const problem = passageProblem(excerpt, passages);
    const targets = passages.filter((item) => item.target);

    return [
      problem !== null && issue("inconsistentFields", "fields.passages", problem),
      (targets.length === 0 || targets.length === passages.length) &&
        issue(
          "missingInteraction",
          "fields.passages",
          "Give both targets and plausible alternatives.",
        ),
    ].filter((item) => item !== false);
  },
  writtenFields: fields.describe(
    "Include all context in the excerpt, even on replay. Preserve line breaks. Use neutral IDs and list passages in reading order. Give plausible alternatives of similar length and form. Ask for the exact number of targets. Keep their words out of the prompt, bridge and hints. Give each a short reason and use side only for meaningful groups.",
  ),
});
