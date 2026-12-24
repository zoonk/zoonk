import { type Filter, and } from "@zoonk/db";
import { isCurrentStep } from "./lesson-versions";

export const MAX_LESSONS_PER_REGENERATION = 25;

export type LessonRegenerationFilter = { model?: string | null; promptVersion?: string | null };

export function getLessonRegenerationWhere({
  model,
  promptVersion,
}: LessonRegenerationFilter): Filter<"Lesson"> {
  return (lesson) =>
    and(
      lesson.contentStatus.eq("completed"),
      lesson.specStatus.eq("completed"),
      lesson.steps.some((step, tools) =>
        and(
          isCurrentStep(step, tools),
          ...(model ? [step.model.eq(model)] : []),
          ...(promptVersion ? [step.promptVersion.eq(promptVersion)] : []),
        ),
      ),
    );
}
