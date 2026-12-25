import "server-only";
import { type Course, type ExamBlueprint, type Filter, db, jsonAt } from "@zoonk/db";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { parsePlanGraph } from "../../plans/path/plan-state";

const PUBLIC_EXAM = {
  ownerId: { isNull: true },
  visibility: "public",
} satisfies Filter<"examBlueprints">;

async function toCourseExam({
  blueprint,
  graph,
  language,
}: {
  blueprint: ExamBlueprint;
  graph: unknown;
  language: string;
}) {
  return {
    blueprint: await toLearnerBlueprint({ blueprint, language }),
    graph: parsePlanGraph(graph),
    language,
  };
}

async function findQuestionBankExam(course: Pick<Course, "id" | "language">) {
  const chapter = {
    courses: { courseId: course.id },
    visibility: "public",
  } satisfies Filter<"chapters">;

  const blueprints = await db.query.examBlueprints.findMany({
    limit: 2,
    orderBy: { id: "asc" },
    where: {
      items: {
        skill: {
          OR: [
            { chapters: { chapter } },
            {
              lessons: {
                lesson: {
                  chapters: { chapter },
                  setAsideAt: { isNull: true },
                  visibility: "public",
                },
              },
            },
          ],
          visibility: "public",
        },
      },
      ...PUBLIC_EXAM,
    },
    with: { skillGraphs: { where: { language: course.language } } },
  });

  const [found] = blueprints;

  if (blueprints.length !== 1 || !found) {
    return null;
  }

  const { skillGraphs, ...blueprint } = found;
  return toCourseExam({ blueprint, graph: skillGraphs[0]?.graph, language: course.language });
}

/**
 * Only a course made for the whole exam is that exam's course; a subject course an exam reuses
 * stays a course of its own. The exam that owns the course comes first, then an exam whose graph
 * names it, then its question bank; never its title. The exam reads in the course's language,
 * which is the language of the graph found for it.
 */
export async function loadCourseExam(courseId: string) {
  const course = await db.query.courses.findFirst({
    columns: { landingPage: false },
    where: { format: "exam", id: courseId, visibility: "public" },
  });

  if (!course) {
    return null;
  }

  const owners = await db.query.examSkillGraphs.findMany({
    limit: 2,
    orderBy: { id: "asc" },
    where: { examBlueprint: PUBLIC_EXAM, primaryCourseId: courseId },
    with: { examBlueprint: true },
  });

  const linked =
    owners.length > 0
      ? owners
      : await db.query.examSkillGraphs.findMany({
          limit: 2,
          orderBy: { id: "asc" },
          where: {
            RAW: (row) => jsonAt(row.graph, ["skills"]).contains([{ courseIds: [courseId] }]),
            examBlueprint: PUBLIC_EXAM,
            language: course.language,
          },
          with: { examBlueprint: true },
        });

  const [stored] = linked;

  if (linked.length > 0) {
    return linked.length === 1 && stored
      ? toCourseExam({
          blueprint: stored.examBlueprint,
          graph: stored.graph,
          language: stored.language,
        })
      : null;
  }

  return findQuestionBankExam(course);
}
