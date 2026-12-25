import { MAX_CHOICE_OPTIONS } from "@zoonk/core/library/steps/contract/choice-limits";
import { stepContentSchemas } from "@zoonk/core/library/steps/contract/step-contract";
import { z } from "zod";

const { options } = stepContentSchemas.check.shape;

const optionSchema = options.element.extend({
  reason: z
    .string()
    .meta({
      description:
        "Why it's right or wrong. Empty on the right option when only the picked option's reason explains the miss",
    }),
});

/** A lesson's own question always gives a reason; one built from a call's mistakes can leave it out. */
export const checkContentViewSchema = stepContentSchemas.check.safeExtend({
  options: z.array(optionSchema).min(2).max(MAX_CHOICE_OPTIONS),
});
