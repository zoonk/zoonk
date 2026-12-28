import { DRAWN_FORMS } from "@zoonk/ai/tasks/tutor/figure-forms";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { codeRunnerTemplate } from "../library/activities/templates/computing";
import { formulaModelTemplate } from "../library/activities/templates/formula-model";
import { timelineTemplate } from "../library/activities/templates/history-society";

const cell = z.string().trim().min(1);
export const tableFields = z
  .object({ headings: z.array(cell).min(2), rows: z.array(z.array(cell)).min(1) })
  .strict()
  .refine(
    ({ headings, rows }) => rows.every((row) => row.length === headings.length),
    "Every row must match the number of headings",
  );
export const workedFields = z.object({ steps: z.array(cell).min(2) }).strict();
export const figureContentSchema = z
  .union([
    z
      .discriminatedUnion("template", [
        formulaModelTemplate.explore,
        timelineTemplate.explore,
        codeRunnerTemplate.explore,
      ])
      .meta({ id: "TutorActivity" }),
    z.object({ fields: tableFields, template: z.literal("table") }).strict(),
    z.object({ fields: workedFields, template: z.literal("workedSteps") }).strict(),
  ])
  .meta({ id: "TutorFigureContent" });
export type FigureContent = z.infer<typeof figureContentSchema>;
export const tutorFigureSchema = z
  .object({
    content: figureContentSchema.nullable(),
    form: z.enum(DRAWN_FORMS),
    id: uuidSchema(),
    status: z.enum(["drawing", "ready", "failed"]),
  })
  .strict()
  .meta({ id: "TutorFigure" });
export type TutorFigureView = z.infer<typeof tutorFigureSchema>;
export const teachingChangeSchema = z
  .object({
    canApply: z.boolean(),
    form: z.enum(DRAWN_FORMS),
    id: uuidSchema(),
    status: z.enum(["proposed", "applied", "undone"]),
  })
  .strict()
  .meta({ id: "TeachingChange" });
export type TeachingChangeView = z.infer<typeof teachingChangeSchema>;
export const teachingChangeDecisionInputSchema = z
  .object({ status: z.enum(["applied", "undone"]) })
  .strict()
  .meta({ id: "TeachingChangeDecisionInput" });
export type TeachingChangeDecision = z.infer<typeof teachingChangeDecisionInputSchema>;
export const teachingChangeAnswerSchema = z
  .object({ change: teachingChangeSchema, figure: tutorFigureSchema.nullable() })
  .meta({ id: "TeachingChangeDecision" });
export type TeachingChangeAnswerView = z.infer<typeof teachingChangeAnswerSchema>;
export const appliedFigureSchema = z
  .object({ changeId: uuidSchema(), content: figureContentSchema, stepId: uuidSchema() })
  .meta({ id: "AppliedFigure" });
export type AppliedFigure = z.infer<typeof appliedFigureSchema>;
export const LESSON_QUESTION_TEACHING_CHANGE_PART = "data-teaching-change";
export const LESSON_QUESTION_FIGURE_PART = "data-figure";
