import { PRACTICE_PROMPT_CHARACTERS } from "@zoonk/ai/tasks/_utils/screen-length";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import {
  explanationSchema,
  promptSchema,
  stepImageRequestSchema,
} from "../steps/contract/content-schemas";
import {
  activityCheckSchema,
  activityDataSchema,
  writtenActivityDataSchema,
} from "./activity-schemas";

const exampleDataSchema = z.object({ isExample: z.literal(true) }).strict();

function writtenPracticeSchema(id: string, fields: z.ZodType, data: z.ZodType) {
  return z.strictObject({
    check: activityCheckSchema,
    data: data.optional(),
    fields,
    image: stepImageRequestSchema.optional(),
    opening: explanationSchema.describe(
      "The first screen: one sentence that sets the scene, and one that tells the finished example it shows.",
    ),
    prompt: aimForCharacters(promptSchema, PRACTICE_PROMPT_CHARACTERS),
    template: z.literal(id),
  });
}

/** `writtenContent` is a practice as its writer sends it; `storedContent` turns it into the activity that's saved, once code has drawn its data. */
export function writtenPracticeSchemas({
  drawsData,
  fields,
  id,
}: {
  drawsData: boolean;
  fields: z.ZodType;
  id: string;
}) {
  return {
    storedContent: writtenPracticeSchema(id, fields, activityDataSchema).transform(
      ({ opening, ...content }) => ({
        ...content,
        // Apps installed before practices were guided read a title and a list of hints.
        practice: {
          bridge: { text: opening, title: content.prompt.replaceAll(/\s+/gu, " ") },
          hints: [],
        },
      }),
    ),
    writtenContent: writtenPracticeSchema(
      id,
      fields,
      drawsData ? writtenActivityDataSchema : exampleDataSchema,
    ),
  };
}
