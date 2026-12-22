import "server-only";
import { z } from "zod";
import { COMPANY_MODELS } from "../../content-fixes/handlers/registry";
import { defineCapability } from "./define-capability";

const operationSchema = z.object({
  example: z.json().optional(),
  fields: z.array(z.string()).readonly(),
  operation: z.string(),
  rules: z.string(),
});

export const describeChanges = defineCapability({
  command: "changes options",
  description:
    "Everything that can be changed, by model: each operation's rules, fields and an example. A lesson's screen is a Step, and its practice question an Item. Read the models you need before check_changes or propose_changes. In your company's lessons, new pictures, recordings and icons are made only once an admin asks for them, and a changed screen keeps the example box that still fits: `remark` isn't available.",
  effect: "read",
  input: z.strictObject({
    models: z
      .string()
      .optional()
      .meta({ description: "Only these, by comma, such as Course,Lesson; all when left out" }),
  }),
  name: "describe_changes",
  output: z.object({
    models: z.array(z.object({ model: z.string(), operations: z.array(operationSchema) })),
  }),
  path: "/change-options",
  role: "member",
  run: async (_actor, { models }) => {
    const asked = models?.split(",").map((model) => model.trim());
    const unknown = asked?.find((model) => !COMPANY_MODELS.has(model));

    if (unknown !== undefined) {
      const known = [...COMPANY_MODELS.keys()].toSorted().join(", ");
      return { message: `No model ${unknown}. There's ${known}.`, status: "invalid" };
    }

    return {
      data: {
        models: [...COMPANY_MODELS]
          .filter(([model]) => !asked || asked.includes(model))
          .map(([model, operations]) => ({ model, operations })),
      },
      status: "ok",
    };
  },
  summary: "What can change, and how",
  title: "What can change",
});
