import {
  LESSON_SCREEN_KINDS,
  type LessonScreen,
  type LessonSpec,
  isPlannedActivity,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { LESSON_VISUAL_KINDS } from "@zoonk/ai/tasks/lesson-spec/lesson-visuals";
import { z } from "zod";

/** Plans saved before screens named their visual's kind show a picture or a template, or nothing. */
function savedVisualKind(screen: Omit<LessonScreen, "visualKind">): LessonScreen["visualKind"] {
  if (isPlannedActivity(screen)) {
    return "template";
  }

  if (screen.visual) {
    return "picture";
  }

  return screen.activityTemplate ? "template" : "none";
}

/** `Lesson.spec` holds the normalized spec `generateLessonSpec` returns: skill indexes are 0-based. */
const storedLessonSpecSchema: z.ZodType<LessonSpec> = z
  .object({
    canDo: z.string(),
    description: z.string(),
    drawn: z
      .object({
        facts: z.array(z.string()),
        goal: z.string(),
        learner: z.string(),
        needs: z.array(z.string()).optional(),
      })
      .optional(),
    estimatedMinutes: z.number(),
    screens: z.array(
      z
        .object({
          activityTemplate: z.string().nullable(),
          brief: z.string(),
          kind: z.enum(LESSON_SCREEN_KINDS),
          skills: z.array(z.number().int().nonnegative()),
          visual: z.string().nullable(),
          visualKind: z.enum(LESSON_VISUAL_KINDS).optional(),
        })
        .transform(({ visualKind, ...screen }) => ({
          ...screen,
          visualKind: visualKind ?? savedVisualKind(screen),
        })),
    ),
    skills: z
      .array(
        z.object({
          description: z.string(),
          example: z.string(),
          hard: z.boolean(),
          name: z.string(),
          topic: z.string(),
          useCase: z.string(),
        }),
      )
      .min(1),
    title: z.string(),
  })
  .refine((spec) => spec.drawn !== undefined || spec.screens.length > 0, {
    error: "A plan without a drawing needs its screens",
  });

export function parseStoredLessonSpec(spec: unknown): LessonSpec | null {
  const parsed = storedLessonSpecSchema.safeParse(spec);
  return parsed.success ? parsed.data : null;
}
