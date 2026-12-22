import { z } from "zod";

/** Each input's own JSON schema, by name. */
export function readInputFields(input: z.ZodObject) {
  return Object.entries(input.shape).map(([name, field]) => ({
    name,
    schema: z.toJSONSchema(field, { io: "input" }),
  }));
}
