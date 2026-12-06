import "server-only";
import { prisma } from "@zoonk/db";
import { type CandidateExam, toCandidateExam } from "../../exams/candidate-exams";
import { asksShortAnswers, readGoalExamFormats } from "../../exams/short-answers";
import { readLearnerExamContent, toLearnerBlueprint } from "../../exams/words/learner-exam";
import { lessonGoalsFilter } from "../../sources/goal-material";

const MAX_LESSON_EXAMS = 3;

type LessonGoalsOf = Parameters<typeof lessonGoalsFilter>[0];

/** Internal workflow bridge: the lesson must come from the workflow planning or writing it. */
export async function loadLessonExams(
  input: LessonGoalsOf & { language: string },
): Promise<CandidateExam[]> {
  const blueprints = await prisma.examBlueprint.findMany({
    orderBy: { updatedAt: "desc" },
    take: MAX_LESSON_EXAMS,
    where: {
      goals: { some: { kind: "exam", language: input.language, ...lessonGoalsFilter(input) } },
      ownerId: null,
    },
  });

  const localized = await Promise.all(
    blueprints.map((blueprint) =>
      toLearnerBlueprint({ blueprint, language: input.language, wording: "store" }),
    ),
  );

  return localized.map((blueprint) => toCandidateExam(blueprint));
}

/** Internal workflow bridge: the lesson must come from the workflow planning or writing it. */
export async function loadLessonShortAnswers(
  input: LessonGoalsOf & { language: string },
): Promise<boolean> {
  const goals = { ...lessonGoalsFilter(input), language: input.language };

  const [blueprints, noticeGoals] = await Promise.all([
    prisma.examBlueprint.findMany({ where: { goals: { some: goals } } }),
    prisma.goal.findMany({
      select: { details: true, kind: true },
      where: { ...goals, examBlueprintId: null, kind: "exam" },
    }),
  ]);

  const localized = await Promise.all(
    blueprints.map((blueprint) =>
      toLearnerBlueprint({ blueprint, language: input.language, wording: "store" }),
    ),
  );

  return [
    ...localized.map((blueprint) => readLearnerExamContent(blueprint).structure),
    ...noticeGoals.map((goal) => readGoalExamFormats({ goal, structure: null })),
  ].some((formats) => asksShortAnswers(formats));
}
