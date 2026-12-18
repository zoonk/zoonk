import { DRAWN_FORMS, LENS_FORMS } from "@zoonk/ai/tasks/profile/lens-catalog";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { exploreActivitySchema } from "../activities/activity-templates";

const cell = z.string().trim().min(1);
export const tableSchema = z.object({
  headings: z.array(cell).min(2),
  rows: z.array(z.array(cell)).min(1),
});
export const stepsSchema = z.object({ steps: z.array(cell).min(2) });

export const sceneSchema = z.object({ scene: cell });

const drawing = exploreActivitySchema.meta({ id: "LessonFigureActivity" });
const drawnForm = z.enum(DRAWN_FORMS);
export const formContentSchema = z
  .discriminatedUnion("form", [
    z.object({ explore: drawing, form: drawnForm }),
    z.object({ form: z.literal("table"), table: tableSchema }),
    stepsSchema.extend({ form: z.literal("workedSteps") }),
    sceneSchema.extend({ form: z.literal("scene") }),
  ])
  .meta({ id: "LessonFormContent" });
export type FormContent = z.infer<typeof formContentSchema>;

const form = z.enum(LENS_FORMS);

const appliedFigureSchema = z.object({
  changeId: uuidSchema(),
  explore: drawing,
  form: drawnForm,
  stepId: uuidSchema(),
});
export type AppliedFigure = z.infer<typeof appliedFigureSchema>;

export const presentationSchema = z
  .object({
    applied: z.array(appliedFigureSchema).optional(),
    available: z.array(form),
    lead: form.nullable(),
    original: form.nullable(),
    ready: z.array(formContentSchema),
    stepId: uuidSchema(),
    suppressedPictureStepIds: z
      .array(uuidSchema())
      .optional()
      .meta({
        description:
          "Omit the picture on each listed explanation, including when no other form is ready. Keep its text and activities.",
      }),
    worldLine: cell.nullable(),
  })
  .meta({ id: "LessonPresentation" });
export type Presentation = z.infer<typeof presentationSchema>;
export const presentationRequestSchema = z
  .object({ action: z.enum(["prepare", "picked"]), form, stepId: uuidSchema() })
  .strict();
export type PresentationRequest = z.infer<typeof presentationRequestSchema>;
