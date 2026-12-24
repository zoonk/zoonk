import "server-only";
import { type TransactionClient, and, prisma, queryRows, sql } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { COURSE_LIST_CACHE_TAG, getCourseCacheTag } from "../../cache/tags";
import {
  courseContentLanguage,
  getCourseEditionProblem,
  joinCourseEditionFamily,
  readCourseEditionPair,
} from "../../courses/_utils/course-edition-family";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { getContentCountryScope } from "../content-country";
import { getSinglePlanCourseId } from "./goal-plan-graph";

async function readOrigin(db: TransactionClient, editionId: string) {
  const goals = await db.orm.public.Goal.where((row) =>
    and(
      row.primaryCourseId.eq(editionId),
      row.replacesGoalId.isNull(),
      row.sourceCourseId.isNotNull(),
    ),
  )
    .select("audience", "contentCountry", "language")
    .include("plan", (plan) => plan.select("graph"))
    .include("sourceCourse", (sourceCourse) => sourceCourse.select("audience", "country", "id"))
    .all();

  const origin = goals[0]?.sourceCourse;

  if (!origin || !goals.every((goal) => goal.sourceCourse?.id === origin.id)) {
    return null;
  }

  const goal = goals.find((row) => {
    const graph = parsePlanGraph(row.plan?.graph);

    return (
      row.audience === origin.audience &&
      row.contentCountry === origin.country &&
      graph.editionCandidate &&
      getSinglePlanCourseId(graph) === editionId
    );
  });

  return goal
    ? { courseId: origin.id, editionId, language: courseContentLanguage(goal.language) }
    : null;
}

export async function linkResolvedCourseEdition({
  courseId: editionId,
}: {
  courseId: string;
}): Promise<void> {
  const source = await prisma.orm.public.Goal.where((row) =>
    and(
      row.primaryCourseId.eq(editionId),
      row.replacesGoalId.isNull(),
      row.sourceCourseId.isNotNull(),
    ),
  )
    .select("sourceCourseId")
    .first();

  if (!source?.sourceCourseId) {
    return;
  }

  const ids = [source.sourceCourseId, editionId];

  const linked = await prisma.transaction(async (tx) => {
    await queryRows(
      sql`SELECT id FROM courses WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR NO KEY UPDATE`,
      {},
      tx,
    );

    const origin = await readOrigin(tx, editionId);

    if (!origin || origin.courseId !== source.sourceCourseId) {
      return false;
    }

    const pair = await readCourseEditionPair(tx, origin);

    if (
      !pair ||
      (pair.course.familyId !== null && pair.course.familyId === pair.edition.familyId) ||
      courseContentLanguage(pair.edition.language) !== origin.language ||
      pair.edition.audience !== pair.course.audience ||
      getContentCountryScope({ country: pair.edition.country, language: pair.edition.language }) !==
        getContentCountryScope({ country: pair.course.country, language: pair.edition.language }) ||
      (await getCourseEditionProblem(tx, pair))
    ) {
      return false;
    }

    await joinCourseEditionFamily(tx, pair);
    return true;
  });

  if (linked) {
    revalidateCourseContent([COURSE_LIST_CACHE_TAG, ...ids.map((id) => getCourseCacheTag(id))]);
  }
}
