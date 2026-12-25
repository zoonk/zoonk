import "server-only";
import { type ExamBlueprint, type Filter, db } from "@zoonk/db";
import { type CandidateExam, toCandidateExam } from "../../exams/candidate-exams";
import { asksShortAnswers, readGoalExamFormats } from "../../exams/short-answers";
import { MissingExamWordsError } from "../../exams/words/exam-words";
import { readLearnerExamContent, toLearnerBlueprint } from "../../exams/words/learner-exam";
import { lessonGoalsFilter } from "../../sources/goal-material";

const MAX_LESSON_EXAMS = 3;

type LessonGoalsOf = Parameters<typeof lessonGoalsFilter>[0];

async function wordedLessonExams(blueprints: ExamBlueprint[], language: string) {
  const rows = await Promise.all(
    blueprints.map(async (blueprint) => {
      try {
        return await toLearnerBlueprint({ blueprint, language, wording: "store" });
      } catch (error) {
        if (error instanceof MissingExamWordsError) {
          return null;
        }

        throw error;
      }
    }),
  );

  return rows.filter((row) => row !== null);
}

/** Internal workflow bridge: the lesson must come from the workflow planning or writing it. */
export async function loadLessonExams(
  input: LessonGoalsOf & { language: string },
): Promise<CandidateExam[]> {
  const blueprints = await db.query.examBlueprints.findMany({
    orderBy: { updatedAt: "desc" },
    where: {
      goals: { kind: "exam", language: input.language, ...lessonGoalsFilter(input) },
      ownerId: { isNull: true },
    },
  });

  const localized = await wordedLessonExams(blueprints, input.language);

  return localized.slice(0, MAX_LESSON_EXAMS).map((blueprint) => toCandidateExam(blueprint));
}

/** Internal workflow bridge: the lesson must come from the workflow planning or writing it. */
export async function loadLessonShortAnswers(
  input: LessonGoalsOf & { language: string },
): Promise<boolean> {
  const goals = { ...lessonGoalsFilter(input), language: input.language } satisfies Filter<"goals">;

  const [blueprints, noticeGoals] = await Promise.all([
    db.query.examBlueprints.findMany({ where: { goals } }),
    db.query.goals.findMany({
      columns: { details: true, kind: true },
      where: { ...goals, examBlueprintId: { isNull: true }, kind: "exam" },
    }),
  ]);

  const localized = await wordedLessonExams(blueprints, input.language);

  return [
    ...localized.map((blueprint) => readLearnerExamContent(blueprint).structure),
    ...noticeGoals.map((goal) => readGoalExamFormats({ goal, structure: null })),
  ].some((formats) => asksShortAnswers(formats));
}
