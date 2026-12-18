import { LENS_FORMS } from "@zoonk/ai/tasks/profile/lens-catalog";
import { lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { formulaModelTemplate } from "../activities/templates/formula-model";
import { shapesSchema } from "../activities/templates/shapes";

const cell = z.string().trim().min(1);
export const tableSchema = z.object({
  headings: z.array(cell).min(2),
  rows: z.array(z.array(cell)).min(1),
});
export const stepsSchema = z.object({ steps: z.array(cell).min(2) });
export const codeSchema = z.object({ code: cell });
export const sceneSchema = z.object({ scene: cell });

export const formContentSchema = z
  .discriminatedUnion("form", [
    z.object({ form: z.literal("diagram"), shapes: shapesSchema }),
    z.object({ explore: formulaModelTemplate.explore, form: z.literal("explorable") }),
    z.object({ form: z.literal("table"), table: tableSchema }),
    z.object({ form: z.enum(["chart", "timeline"]), visual: lessonVisualSchema }),
    stepsSchema.extend({ form: z.literal("workedSteps") }),
    codeSchema.extend({ form: z.literal("code") }),
    sceneSchema.extend({ form: z.literal("scene") }),
  ])
  .meta({ id: "LessonFormContent" });
export type FormContent = z.infer<typeof formContentSchema>;

const form = z.enum(LENS_FORMS);
export const presentationSchema = z
  .object({
    available: z.array(form),
    lead: form.nullable(),
    original: form.nullable(),
    ready: z.array(formContentSchema),
    stepId: uuidSchema(),
    worldLine: cell.nullable(),
  })
  .meta({ id: "LessonPresentation" });
export type Presentation = z.infer<typeof presentationSchema>;
export const presentationRequestSchema = z
  .object({ action: z.enum(["prepare", "picked"]), form, stepId: uuidSchema() })
  .strict();
export type PresentationRequest = z.infer<typeof presentationRequestSchema>;
