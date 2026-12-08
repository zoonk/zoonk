import "server-only";
import { type Course, type ExamBlueprint, prisma } from "@zoonk/db";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { parsePlanGraph } from "../../plans/planner/plan-state";

const PUBLIC_EXAM = { ownerId: null, visibility: "public" } as const;

/** A graph row the previous release wrote has no language yet: it is in its notice's. */
function graphsIn(language: string) {
  return { OR: [{ language }, { examBlueprint: { language }, language: null }] };
}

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
  const chapter = { courses: { some: { courseId: course.id } }, visibility: "public" as const };

  const blueprints = await prisma.examBlueprint.findMany({
    include: { skillGraphs: { where: graphsIn(course.language) } },
    take: 2,
    where: {
      items: {
        some: {
          skill: {
            OR: [
              { chapters: { some: { chapter } } },
              {
                lessons: {
                  some: {
                    lesson: {
                      chapters: { some: { chapter } },
                      setAsideAt: null,
                      visibility: "public",
                    },
                  },
                },
              },
            ],
            visibility: "public",
          },
        },
      },
      ...PUBLIC_EXAM,
    },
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
  const course = await prisma.course.findFirst({
    omit: { landingPage: true },
    where: { format: "exam", id: courseId, visibility: "public" },
  });

  if (!course) {
    return null;
  }

  const owners = await prisma.examSkillGraph.findMany({
    include: { examBlueprint: true },
    take: 2,
    where: { examBlueprint: PUBLIC_EXAM, primaryCourseId: courseId },
  });

  const linked =
    owners.length > 0
      ? owners
      : await prisma.examSkillGraph.findMany({
          include: { examBlueprint: true },
          take: 2,
          where: {
            AND: [graphsIn(course.language)],
            examBlueprint: PUBLIC_EXAM,
            graph: { array_contains: [{ courseIds: [courseId] }], path: ["skills"] },
          },
        });

  const [stored] = linked;

  if (linked.length > 0) {
    return linked.length === 1 && stored
      ? toCourseExam({
          blueprint: stored.examBlueprint,
          graph: stored.graph,
          language: stored.language ?? stored.examBlueprint.language,
        })
      : null;
  }

  return findQuestionBankExam(course);
}
