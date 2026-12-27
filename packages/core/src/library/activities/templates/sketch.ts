import { z } from "zod";
import { pictureRequestSchema, promptSchema } from "../../steps/contract/content-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { inkRemaining, sketchSubmissionSchema } from "../sketch-contract";
import { issue } from "./_utils/template-helpers";

const MAX_CRITERIA = 4;

export const sketchTemplate = defineActivityTemplate({
  checks: ["explore"],
  deferrable: true,
  description:
    "Only when drawing is the skill. Sketch one subject freehand from a reference, then compare with the lesson’s construction. Supply two separate square picture requests in the fields and a short comparison prompt. No additional image.",
  fields: z.strictObject({
    comparison: promptSchema,
    construction: pictureRequestSchema,
    criteria: z
      .array(z.strictObject({ revision: promptSchema, strength: promptSchema }))
      .min(1)
      .max(MAX_CRITERIA),
    reference: pictureRequestSchema,
  }),
  id: "sketch",
  needsData: false,
  presentation: {
    exercise:
      "Reference above a small square drawing pad with undo. The learner may defer. Use the pad or photograph a drawing on paper.",
    result:
      "The learner’s drawing beside the separate construction at label size. Point out a taught relation that works and one to change. Never judge style.",
  },
  readAnswer: (_, answer) => {
    const parsed = sketchSubmissionSchema.safeParse(answer);

    if (!parsed.success) {
      return null;
    }

    if (parsed.data.kind === "sketchPhoto") {
      return { complete: true, readings: { kind: "sketch", strokes: [] }, valid: true };
    }

    return {
      complete: inkRemaining(parsed.data.strokes) === 0,
      readings: parsed.data,
      valid: true,
    };
  },
  requiresPractice: true,
  verifyCheck: ({ fields, image, practice }) =>
    !practice || image || fields.reference.prompt === fields.construction.prompt
      ? [
          issue(
            "inconsistentFields",
            "fields",
            "Use a practice with distinct reference and construction requests and no additional image.",
          ),
        ]
      : [],
});
