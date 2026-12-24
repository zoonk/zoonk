import "server-only";
import { type Course, type ExamBlueprint, type Filter, and, jsonAt, or, prisma } from "@zoonk/db";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { parsePlanGraph } from "../../plans/path/plan-state";

const PUBLIC_EXAM: Filter<"ExamBlueprint"> = (exam) =>
  and(exam.ownerId.isNull(), exam.visibility.eq("public"));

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
  const inCourse: Filter<"Chapter"> = (chapter) =>
    and(chapter.courses.some({ courseId: course.id }), chapter.visibility.eq("public"));

  const blueprints = await prisma.orm.public.ExamBlueprint.where(PUBLIC_EXAM)
    .where((exam) =>
      exam.items.some((item) =>
        item.skill.some((skill) =>
          and(
            or(
              skill.chapters.some((tag) => tag.chapter.some(inCourse)),
              skill.lessons.some((tag) =>
                tag.lesson.some((lesson) =>
                  and(
                    lesson.chapters.some((entry) => entry.chapter.some(inCourse)),
                    lesson.setAsideAt.isNull(),
                    lesson.visibility.eq("public"),
                  ),
                ),
              ),
            ),
            skill.visibility.eq("public"),
          ),
        ),
      ),
    )
    .limit(2)
    .include("skillGraphs", (skillGraphs) => skillGraphs.where({ language: course.language }))
    .all();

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
  const course = await prisma.orm.public.Course.where({
    format: "exam",
    id: courseId,
    visibility: "public",
  })
    .select("id", "language")
    .first();

  if (!course) {
    return null;
  }

  const owners = await prisma.orm.public.ExamSkillGraph.where((row) =>
    and(row.examBlueprint.some(PUBLIC_EXAM), row.primaryCourseId.eq(courseId)),
  )
    .limit(2)
    .include("examBlueprint")
    .all();

  const linked =
    owners.length > 0
      ? owners
      : await prisma.orm.public.ExamSkillGraph.where((row, tools) =>
          and(
            row.examBlueprint.some(PUBLIC_EXAM),
            jsonAt(tools, row.graph, ["skills"]).contains([{ courseIds: [courseId] }]),
            row.language.eq(course.language),
          ),
        )
          .limit(2)
          .include("examBlueprint")
          .all();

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
