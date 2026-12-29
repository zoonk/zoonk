import { z } from "zod";
import { idSchema } from "./fix-handler";

/** `{ model, id, remove: true }`, for whatever a company can take off by its id alone. */
export function removalProposal({ model, rules }: { model: string; rules: string }) {
  return {
    rules: `{ model: "${model}", id, remove: true }. ${rules}`,
    schema: z
      .strictObject({ id: idSchema, model: z.literal(model), remove: z.literal(true) })
      .transform(({ id }) => ({ id })),
  };
}
