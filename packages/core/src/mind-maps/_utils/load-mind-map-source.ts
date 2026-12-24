import "server-only";
import {
  type MindMapChapter,
  type MindMapLesson,
} from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { type Step, listOf, prisma, related } from "@zoonk/db";
import { readLessonMapSentences } from "../../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { safeParseStepContent } from "../../library/steps/contract/step-contract";

type TeachingStep = Pick<Step, "content" | "kind">;

function toScreen(step: TeachingStep): MindMapLesson["screens"] {
  if (step.kind === "explanation") {
    const parsed = safeParseStepContent("explanation", step.content);
    return parsed.success ? [{ text: parsed.data.text, title: parsed.data.title ?? null }] : [];
  }

  const parsed = safeParseStepContent("workedExample", step.content);

  if (!parsed.success) {
    return [];
  }

  const { problem, result, steps, title } = parsed.data;
  const text = [problem, ...steps.map((item) => item.text), result].join(" ");

  return [{ text, title: title ?? null }];
}

/** Excludes questions; null without written lessons. */
export async function loadMindMapSource(chapterId: string): Promise<MindMapChapter | null> {
  const chapter = await prisma.orm.public.Chapter.where({ id: chapterId })
    .select("description", "language", "objectives", "title")
    .include("lessons", (placements) =>
      placements
        .where((row) => row.lesson.some({ contentStatus: "completed" }))
        .orderBy((row) => row.position.asc())
        .select("position")
        .include("lesson", (lesson) =>
          lesson.select("canDo", "summary", "title").include("steps", (steps) =>
            steps
              .where(CURRENT_STEPS)
              .where((step) => step.kind.in(["explanation", "workedExample"]))
              .orderBy((step) => step.position.asc())
              .select("content", "kind"),
          ),
        ),
    )
    .first();

  if (!chapter || chapter.lessons.length === 0) {
    return null;
  }

  return {
    description: chapter.description,
    language: chapter.language,
    lessons: chapter.lessons.map((placement) => {
      const lesson = related(placement.lesson);

      return {
        canDo: lesson.canDo,
        screens: lesson.steps.flatMap((step) => toScreen(step)),
        summary: readLessonMapSentences(lesson.summary),
        title: lesson.title,
      };
    }),
    objectives: listOf(chapter.objectives),
    title: chapter.title,
  };
}
