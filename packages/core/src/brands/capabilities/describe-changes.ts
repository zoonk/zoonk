import "server-only";
import { z } from "zod";
import { COMPANY_MODELS } from "../../content-fixes/handlers/registry";
import { LESSON_GUIDE } from "./_utils/lesson-guide";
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
    "Everything that can be changed, by model: each operation's rules, fields and an example. A lesson's screen is a Step, and its practice question an Item. Before writing a lesson's screens, ask for guide: lesson, which says how with a whole example. Read the models you need before check_changes or propose_changes. In your company's lessons, new pictures, recordings and icons are made only once an admin asks for them, and a changed screen keeps the example box that still fits: `remark` isn't available.",
  effect: "read",
  input: z.strictObject({
    guide: z
      .enum(["lesson"])
      .optional()
      .meta({
        description:
          "lesson: how to write a lesson's screens so people learn from them, with a whole example. Alone, it leaves the models out",
      }),
    models: z
      .string()
      .optional()
      .meta({ description: "Only these, by comma, such as Course,Lesson; all when left out" }),
  }),
  name: "describe_changes",
  output: z.object({
    guide: z.string().optional().meta({ description: "Markdown, when it was asked for" }),
    models: z.array(z.object({ model: z.string(), operations: z.array(operationSchema) })),
  }),
  path: "/change-options",
  products: ["brands", "teams"],
  role: "member",
  run: async ({ product }, { guide, models }) => {
    const changeable = COMPANY_MODELS[product];
    const asked = models?.split(",").map((model) => model.trim());
    const unknown = asked?.find((model) => !changeable.has(model));

    if (unknown !== undefined) {
      const known = [...changeable.keys()].toSorted().join(", ");
      return { message: `No model ${unknown}. There's ${known}.`, status: "invalid" };
    }

    const shown = asked ?? (guide ? [] : [...changeable.keys()]);

    return {
      data: {
        ...(guide && { guide: LESSON_GUIDE }),
        models: [...changeable]
          .filter(([model]) => shown.includes(model))
          .map(([model, operations]) => ({ model, operations })),
      },
      status: "ok",
    };
  },
  summary: "What can change, and how",
  title: "What can change",
});
