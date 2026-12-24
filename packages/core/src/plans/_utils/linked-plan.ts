import "server-only";
import { type Goal, type TransactionClient, and, countRows, not, prisma, related } from "@zoonk/db";
import { TEAM_COURSE } from "../../brands/team/_utils/end-team-study";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { type PlanGraph } from "../path/plan-state";
import { type PathLinkOutline } from "../plan-link-contract";

/**
 * Never the owner's own answers: a link shows only these fields. A plan of a team's course has no
 * link: that it exists is the team's business too.
 */
export async function loadLinkedPlan({
  db = prisma,
  planId,
}: {
  db?: TransactionClient;
  planId: string;
}) {
  const plan = await db.orm.public.Plan.where((row) =>
    and(not(row.goal.some((goal) => goal.primaryCourse.some(TEAM_COURSE))), row.id.eq(planId)),
  )
    .select("graph")
    .include("goal", (goals) =>
      goals
        .select(
          "audience",
          "id",
          "kind",
          "language",
          "subjectIsDiscipline",
          "targetLanguage",
          "userId",
        )
        .include("examBlueprint", (examBlueprint) =>
          examBlueprint.select("id", "language", "name", "visibility"),
        )
        .include("primaryCourse", (primaryCourse) =>
          primaryCourse.select(
            "description",
            "format",
            "id",
            "instrument",
            "isPublished",
            "title",
            "visibility",
          ),
        ),
    )
    .first();

  return plan && { ...plan, goal: related(plan.goal) };
}

/** Whether `loadLinkedPlan` finds this goal's plan, so nobody is offered a link that opens nothing. */
export async function hasPlanLink({
  organizationId,
  primaryCourseId,
}: Pick<Goal, "organizationId" | "primaryCourseId">): Promise<boolean> {
  if (!organizationId || !primaryCourseId) {
    return true;
  }

  const teamCourses = await countRows(
    prisma.orm.public.Course.where({ ...TEAM_COURSE, id: primaryCourseId }),
  );

  return teamCourses === 0;
}

type LinkedPlan = NonNullable<Awaited<ReturnType<typeof loadLinkedPlan>>>;

export async function getLinkSubject(
  goal: LinkedPlan["goal"],
): Promise<PathLinkOutline["subject"]> {
  if (goal.examBlueprint?.visibility === "public") {
    const blueprint = await toLearnerBlueprint({
      blueprint: goal.examBlueprint,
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

  const publicSkills = await prisma.orm.public.Skill.where((row) =>
    and(row.id.in(candidates.map((skill) => skill.skillId)), row.visibility.eq("public")),
  )
    .select("id")
    .all();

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
