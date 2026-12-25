import "server-only";
import { type Goal, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { courseContentLanguage } from "../../courses/_utils/course-edition-family";
import { isOpeningStarted } from "../../goals/_utils/ready-opening";
import { unpinnedCourseSourceId } from "../../goals/course-start-details";
import { getSinglePlanCourseId } from "../../library/curriculum/goal-plan-graph";
import { type AudienceOpening } from "../../library/curriculum/opening-graph";
import { type PlanGraph } from "../path/plan-state";

function getPreviousCourseId(goal: Goal): string | null {
  const openingCourse = isJsonObject(goal.openingSkill) ? goal.openingSkill.course : null;
  return goal.primaryCourseId ?? getString(openingCourse, "id");
}

async function getLocalizedCourseGoalName({
  courseId,
  goal,
  graph,
  tx,
}: {
  courseId: string | null;
  goal: Goal;
  graph: PlanGraph;
  tx: TransactionClient;
}) {
  const sourceId = unpinnedCourseSourceId(goal);

  if (
    !sourceId ||
    !courseId ||
    courseId === sourceId ||
    getSinglePlanCourseId(graph) !== courseId
  ) {
    return null;
  }

  // The plan write holds the learner lock. Read the current name in case the learner renamed it while planning.
  const [course, current] = await Promise.all([
    tx.query.courses.findFirst({
      columns: { language: true, title: true },
      where: { id: courseId },
    }),
    tx.query.goals
      .findFirst({
        columns: { displayName: true, prompt: true, title: true },
        where: { id: goal.id },
      })
      .then(foundRow),
  ]);

  if (
    !course ||
    course.title === current.title ||
    current.title !== current.prompt ||
    courseContentLanguage(course.language) !== courseContentLanguage(goal.language)
  ) {
    return null;
  }

  return {
    displayName: current.displayName === current.prompt ? course.title : undefined,
    title: course.title,
  };
}

async function getNewOpening({
  changesStart,
  goal,
  replacementAudience,
  replacementOpening,
  tx,
}: {
  changesStart: boolean;
  goal: Goal;
  replacementAudience: Goal["audience"];
  replacementOpening?: AudienceOpening;
  tx: TransactionClient;
}) {
  if (!(changesStart || replacementOpening)) {
    return {};
  }

  const current = foundRow(
    await tx.query.goals.findFirst({ columns: { openingStartedAt: true }, where: { id: goal.id } }),
  );

  if (isOpeningStarted(current)) {
    return {};
  }

  return replacementOpening
    ? {
        openingLessonId: replacementOpening.lessonId,
        openingSkill: { ...replacementOpening.skill, audience: replacementAudience },
      }
    : { openingLessonId: null, openingSkill: null };
}

export async function savePlanPrimaryCourse({
  goal,
  graph,
  isFirst,
  linkedAudience,
  primaryCourseId,
  replacementOpening,
  tx,
}: {
  goal: Goal;
  graph: PlanGraph;
  isFirst: boolean;
  linkedAudience?: Goal["audience"];
  primaryCourseId?: string;
  replacementOpening?: AudienceOpening;
  tx: TransactionClient;
}): Promise<void> {
  const localizedName = await getLocalizedCourseGoalName({
    courseId: primaryCourseId ?? goal.primaryCourseId,
    goal,
    graph,
    tx,
  });

  const changesCourse = primaryCourseId && primaryCourseId !== goal.primaryCourseId;
  const changesStart = changesCourse && !isFirst && primaryCourseId !== getPreviousCourseId(goal);

  const replacementAudience =
    replacementOpening?.audience === "practitioner" ? "practitioner" : null;

  const audience = replacementOpening ? replacementAudience : linkedAudience;
  const changesAudience = audience !== undefined && audience !== goal.audience;

  if (changesCourse || localizedName || replacementOpening || changesAudience) {
    foundRow(
      await tx
        .update(tables.goals)
        .set({
          audience,
          ...localizedName,
          ...(changesCourse && { primaryCourseId }),
          ...(changesStart && {
            details: isJsonObject(goal.details)
              ? Object.fromEntries(
                  Object.entries(goal.details).filter(([key]) => key !== "courseStart"),
                )
              : undefined,
          }),
          ...(replacementOpening && { sourceCourseId: null }),
          ...(await getNewOpening({
            changesStart: Boolean(changesStart),
            goal,
            replacementAudience,
            replacementOpening,
            tx,
          })),
        })
        .where(eq(tables.goals.id, goal.id))
        .returning({ id: tables.goals.id }),
    );
  }
}
