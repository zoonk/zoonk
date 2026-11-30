"use server";

import { setStudyBlockSkipped } from "@zoonk/core/sessions/set-study-block-skipped";
import {
  type SetStudyBlockSkippedInput,
  setStudyBlockSkippedBodySchema,
} from "@zoonk/core/sessions/set-study-block-skipped-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const { shownDate, target } = setStudyBlockSkippedBodySchema.shape;
const fields = { goalId: uuidSchema(), shownDate };

const inputSchema = setStudyBlockSkippedBodySchema
  .omit({ shownDate: true })
  .extend({
    target: z.discriminatedUnion("kind", [
      target.options[0].extend({
        goalId: fields.goalId.optional(),
        shownDate: fields.shownDate.optional(),
      }),
      target.options[1].extend(fields),
    ]),
  });

export async function setStudyBlockSkippedAction(input: SetStudyBlockSkippedInput) {
  const parsed = inputSchema.safeParse(input);

  return parsed.success
    ? setStudyBlockSkipped({ ...parsed.data, showsMapReview: true })
    : { status: "notSkippable" as const };
}
