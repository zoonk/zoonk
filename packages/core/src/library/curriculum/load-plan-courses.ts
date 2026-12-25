import "server-only";
import { type Goal, db, sameAs } from "@zoonk/db";
import { type PlanGraph } from "../../plans/path/plan-state";
import { toCourseReaders } from "../private-to";
import { type PlanCourse } from "./plan-courses";

/** The courses a learn goal's plan teaches in, in the plan's order, for a rebuild to keep. */
export async function loadPlanCourses({
  goal,
  graph,
}: {
  goal: Pick<Goal, "kind" | "language" | "targetLanguage">;
  graph: PlanGraph;
}): Promise<PlanCourse[]> {
  if (goal.kind !== "learn") {
    return [];
  }

  const taught = graph.skills.flatMap((skill) =>
    (skill.courseIds ?? []).map((courseId) => ({ courseId, name: skill.name })),
  );

  const byCourse = Map.groupBy(taught, (entry) => entry.courseId);

  if (byCourse.size === 0) {
    return [];
  }

  const courses = await db.query.courses.findMany({
    columns: {
      audience: true,
      country: true,
      id: true,
      organizationId: true,
      title: true,
      userId: true,
      visibility: true,
    },
    where: {
      id: { in: [...byCourse.keys()] },
      language: goal.language,
      targetLanguage: sameAs(goal.targetLanguage),
    },
  });

  const order = [...byCourse.keys()];

  return courses
    .toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    .map((course) => ({
      audience: course.audience,
      country: course.country,
      id: course.id,
      skills: [...new Set((byCourse.get(course.id) ?? []).map((entry) => entry.name))],
      title: course.title,
      ...toCourseReaders(course),
    }));
}
