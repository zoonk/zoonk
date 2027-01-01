import "server-only";
import { type Goal, type TransactionClient, db, matching, tables } from "@zoonk/db";
import { TEAM_COURSE } from "../../brands/team/_utils/end-team-study";
import { toExamReading } from "../../library/exams/exam-reading";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { type PlanGraph } from "../path/plan-state";
import { type PathLinkOutline } from "../plan-link-contract";

/**
 * Never the owner's own answers: a link shows only these fields. A plan of a team's course has no
 * link: that it exists is the team's business too.
 */
export async function loadLinkedPlan({
  db: client = db,
  planId,
}: {
  db?: TransactionClient;
  planId: string;
}) {
  return client.query.plans
    .findFirst({
      columns: { graph: true },
      where: { NOT: { goal: { primaryCourse: TEAM_COURSE } }, id: planId },
      with: {
        goal: {
          columns: {
            audience: true,
            id: true,
            kind: true,
            language: true,
            subjectIsDiscipline: true,
            targetLanguage: true,
            userId: true,
          },
          with: {
            examBlueprint: {
              columns: { id: true, language: true, visibility: true },
              with: { exam: { columns: { name: true } } },
            },
            primaryCourse: {
              columns: {
                description: true,
                format: true,
                id: true,
                instrument: true,
                isPublished: true,
                title: true,
                visibility: true,
              },
            },
          },
        },
      },
    })
    .then((row) => row ?? null);
}

/** Whether `loadLinkedPlan` finds this goal's plan, so nobody is offered a link that opens nothing. */
export async function hasPlanLink({
  organizationId,
  primaryCourseId,
}: Pick<Goal, "organizationId" | "primaryCourseId">): Promise<boolean> {
  if (!organizationId || !primaryCourseId) {
    return true;
  }

  const teamCourses = await db.$count(
    tables.courses,
    matching.courses({ ...TEAM_COURSE, id: primaryCourseId }),
  );

  return teamCourses === 0;
}

type LinkedPlan = NonNullable<Awaited<ReturnType<typeof loadLinkedPlan>>>;

export async function getLinkSubject(
  goal: LinkedPlan["goal"],
): Promise<PathLinkOutline["subject"]> {
  if (goal.examBlueprint?.visibility === "public") {
    const blueprint = await toLearnerBlueprint({
      blueprint: toExamReading(goal.examBlueprint),
      language: goal.language,
    });

    return { description: null, title: blueprint.name };
  }

  const course = goal.primaryCourse;

  return course?.visibility === "public"
    ? { description: course.description, title: course.title }
    : null;
}

export async function keepPublicGraph(graph: PlanGraph): Promise<PlanGraph> {
  const candidates = [...graph.skills, ...(graph.extraSkills ?? [])];

  const publicSkills = await db.query.skills.findMany({
    columns: { id: true },
    where: { id: { in: candidates.map((skill) => skill.skillId) }, visibility: "public" },
  });

  const publicIds = new Set(publicSkills.map((skill) => skill.id));
  const isPublic = (skill: PlanGraph["skills"][number]) => publicIds.has(skill.skillId);
  const skills = graph.skills.filter((skill) => isPublic(skill) && !skill.extra);

  const kept = [...new Set(skills.map((skill) => skill.round))].toSorted((a, b) => a - b);

  const extraSkills = graph.extraSkills
    ?.filter((skill) => isPublic(skill))
    .map((skill) => ({ ...skill, round: Math.max(0, kept.length - 1) }));

  return {
    ...(graph.courseOutline?.instrument && { courseOutline: graph.courseOutline }),
    ...(extraSkills?.length && { extraSkills }),
    // A sentence on why a skill is needed answers the owner's question, not the recipient's.
    skills: skills.map((skill) => ({
      ...skill,
      goalConnection: undefined,
      round: kept.indexOf(skill.round),
    })),
  };
}
