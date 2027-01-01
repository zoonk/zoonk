import { z } from "zod";
import { idSchema } from "./fix-handler";

/** `{ model, id, remove: true }`: what a company changes by naming a row and what to do with it. */
export function pressProposal({ model, op, rules }: { model: string; op: string; rules: string }) {
  return {
    rules: `{ model: "${model}", id, ${op}: true }. ${rules}`,
    schema: z
      .strictObject({ id: idSchema, model: z.literal(model), [op]: z.literal(true) })
      .transform(({ id }) => ({ id: idSchema.parse(id) })),
  };
}
