import { z } from "zod";
import {
  explanationSchema,
  idSchema,
  optionTextSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { aimForItems } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { DEFAULT_PROCESS_ICON, processIconNames } from "../process-icons";
import { issue } from "./_utils/template-helpers";

const STEPS_TARGET = 7;

const processStepSchema = z
  .object({
    /** The player draws only these, so a made-up name shows the default instead of dropping the steps. */
    // oxlint-disable-next-line unicorn/prefer-top-level-await, zoonk/no-silent-catch -- Zod's catch, not a promise's.
    icon: z.enum(processIconNames).catch(DEFAULT_PROCESS_ICON).optional(),
    id: idSchema,
    text: optionTextSchema,
    why: explanationSchema.optional(),
  })
  .strict();

export const processOrderTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    "Assemble a sequence from shuffled parts. Arrange workflow stages to show progression or rebuild a process from dependent steps. Give each piece a concrete situation. When stage names would give away the order, keep them for the feedback and put only the evidence on the pieces. Ask for the direction in the prompt. Only one order may work. Steps are written in their true order; the player shuffles them. Fills: the steps, an icon for each from the allowed Lucide names and why each step comes after the previous one.",
  expected: (fields) => ({ ids: fields.steps.map((step) => step.id), kind: "order" }),
  fields: z
    .object({
      steps: uniqueIdsSchema(processStepSchema, { min: 3 }).describe(aimForItems(STEPS_TARGET)),
    })
    .strict(),
  id: "processOrder",
  needsData: false,
  presentation: {
    exercise:
      "Shuffled steps. The learner taps what comes next. One tapped too early shows its why, so each why says what has to be there first.",
    result: "Correct sequence and comparison with submitted order.",
  },
  verify: (fields) =>
    fields.steps
      .slice(1)
      .filter((step) => !step.why)
      .map((step) =>
        issue("inconsistentFields", "fields.steps", `Step "${step.id}" needs a why for its place`),
      ),
});
