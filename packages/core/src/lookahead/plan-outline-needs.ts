import { type Course, type Goal, type Skill, prisma } from "@zoonk/db";
import "server-only";
import { findUntaughtSkills } from "../library/curriculum/course-outline-state";
import {
  type CourseBandNeed,
  type CourseOutlineNeed,
  type CurriculumScope,
  toExamSkillAreas,
} from "../library/curriculum/curriculum-scope";
import { toSharedGoalName } from "../library/curriculum/shared-graph-prompt";
import { toGoalCandidateExams } from "../library/exams/candidate-exams";
import { type LearnerExamBlueprint, toLearnerExamGoal } from "../library/exams/words/learner-exam";
import { goalUsesTools } from "../plans/_utils/plan-tools";
import { joinOptionSkills } from "../plans/planner/option-skills";
import { isStandIn } from "../plans/planner/plan-item-rules";
import { type ExistingPlanItem } from "../plans/planner/plan-items";
import { parsePlanGraph } from "../plans/planner/plan-state";
import { type OutlineWindow, getOutlineWindow } from "./outline-window";

type NeedSkill = Pick<Skill, "description" | "id" | "level" | "name">;

type NeedCourse = Pick<Course, "id" | "language" | "targetLanguage" | "userId" | "visibility">;

type PlanGoal = Pick<
  Goal,
  "details" | "examBlueprintId" | "kind" | "language" | "primaryCourseId" | "targetLanguage"
> & { examBlueprint: LearnerExamBlueprint | null };

const DEFAULT_LEVEL: CourseBandNeed["level"] = "beginner";

async function loadStandIns({
  goalId,
  outlineWindow,
}: {
  goalId: string;
  outlineWindow: OutlineWindow | null;
}) {
  const plan = await prisma.plan.findUnique({
    select: {
      goal: {
        select: {
          details: true,
          examBlueprint: true,
          examBlueprintId: true,
          kind: true,
          language: true,
          primaryCourseId: true,
          targetLanguage: true,
        },
      },
      graph: true,
      items: {
        orderBy: { position: "asc" },
        select: { skillId: true },
        where: {
          kind: "lesson",
          lessonId: null,
          ...outlineWindow,
          skillId: { not: null },
          status: "todo",
        },
      },
    },
    where: { goalId },
  });

  const skillIds = (plan?.items ?? []).flatMap((item) => (item.skillId ? [item.skillId] : []));

  return plan
    ? {
        goal: await toLearnerExamGoal(plan.goal, prisma, "store"),
        graph: plan.graph,
        skillIds: [...new Set(skillIds)],
      }
    : null;
}

/** Falls back to the goal's course for graph skills without a course mapping. */
export function readSkillCourses({
  graph,
  primaryCourseId,
}: {
  graph: unknown;
  primaryCourseId: string | null;
}): Map<string, string> {
  return new Map(
    parsePlanGraph(graph).skills.flatMap((skill) => {
      const courseId = skill.courseIds?.[0] ?? primaryCourseId;
      return courseId ? [[skill.skillId, courseId] as const] : [];
    }),
  );
}

function toBands({
  areas,
  skills,
  withToolChapters,
}: {
  areas: ReadonlyMap<string, string | null>;
  skills: readonly NeedSkill[];
  withToolChapters: boolean;
}): CourseBandNeed[] {
  const byLevel = Map.groupBy(skills, (skill) => skill.level ?? DEFAULT_LEVEL);

  return [...byLevel.entries()].map(([level, bandSkills]) => ({
    level,
    skills: bandSkills.map(({ description, id, name }) => ({
      area: areas.get(id) ?? null,
      description,
      id,
      key: id,
      name,
    })),
    withToolChapters,
  }));
}

type ScopeGoal = Pick<PlanGoal, "details" | "examBlueprint" | "kind" | "targetLanguage">;

/** Private courses preserve their owner; shared exam outlines use exam identity rather than learner wording. */
export function toPlanCourseScope({
  course,
  goal,
}: {
  course: NeedCourse;
  goal: ScopeGoal;
}): CurriculumScope {
  const ownerId = course.visibility === "private" ? course.userId : null;

  const exams = ownerId
    ? []
    : toGoalCandidateExams({ blueprint: goal.examBlueprint, kind: goal.kind });

  return {
    exams,
    generalGoal: ownerId ? null : toSharedGoalName({ exams, goal, language: course.language }),
    language: course.language,
    ownerId,
    targetLanguage: course.targetLanguage ?? goal.targetLanguage,
  };
}

/** Workflow bridge: authorize goalId first. Returns only wholly untaught skills; partially taught ones need extensions. */
export async function listPlanOutlineNeeds(
  input: Parameters<typeof getOutlineWindow>[0],
): Promise<CourseOutlineNeed[]> {
  const outlineWindow = await getOutlineWindow(input);
  const standIns = await loadStandIns({ goalId: input.goalId, outlineWindow });

  return standIns?.skillIds.length ? toOutlineNeeds(standIns) : [];
}

type StandIns = NonNullable<Awaited<ReturnType<typeof loadStandIns>>>;

function readStandInCourses(standIns: StandIns): Map<string, string> {
  return readSkillCourses({
    graph: standIns.graph,
    primaryCourseId: standIns.goal.primaryCourseId,
  });
}

async function toOutlineNeeds(standIns: StandIns): Promise<CourseOutlineNeed[]> {
  const courseOf = readStandInCourses(standIns);

  const courseIds = [...new Set(standIns.skillIds.flatMap((id) => courseOf.get(id) ?? []))];

  const graphSkills = joinOptionSkills(parsePlanGraph(standIns.graph)).skills;
  const areas = new Map(graphSkills.map((skill) => [skill.skillId, skill.area] as const));

  const [skills, courses, withToolChapters] = await Promise.all([
    prisma.skill.findMany({
      select: { description: true, id: true, level: true, name: true },
      where: { id: { in: standIns.skillIds } },
    }),
    prisma.course.findMany({
      select: { id: true, language: true, targetLanguage: true, userId: true, visibility: true },
      where: { id: { in: courseIds } },
    }),
    goalUsesTools(standIns.goal),
  ]);

  const ordered = standIns.skillIds.flatMap((id) => skills.find((skill) => skill.id === id) ?? []);

  const needs = await Promise.all(
    courses.map(async (course) => {
      const scope = toPlanCourseScope({ course, goal: standIns.goal });
      const courseSkills = ordered.filter((skill) => courseOf.get(skill.id) === course.id);

      const untaught = new Set(
        await findUntaughtSkills({
          courseId: course.id,
          ownerId: scope.ownerId,
          skillIds: courseSkills.map((skill) => skill.id),
          withToolChapters,
        }),
      );

      const bands = toBands({
        areas,
        skills: courseSkills.filter((skill) => untaught.has(skill.id)),
        withToolChapters,
      });

      return {
        bands,
        courseId: course.id,
        scope,
        ...toExamSkillAreas({ scope, skills: graphSkills }),
      };
    }),
  );

  return courseIds.flatMap((courseId) =>
    needs.filter((need) => need.courseId === courseId && need.bands.length > 0),
  );
}

/** Includes partially taught skills; they need extensions rather than an early outline request. */
export async function listTaughtStandInSkills({
  blueprint,
  goal,
  graph,
  items,
}: {
  /** The exam's blueprint a GET already read, so it isn't read again. */
  blueprint?: Pick<LearnerExamBlueprint, "officialName" | "officialRole" | "structure"> | null;
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language" | "primaryCourseId">;
  graph: unknown;
  items: readonly Pick<
    ExistingPlanItem,
    "chapterId" | "kind" | "lessonId" | "skillId" | "status"
  >[];
}): Promise<Set<string>> {
  const skillIds = [
    ...new Set(
      items.flatMap((item) =>
        isStandIn(item) && item.status === "todo" && item.skillId ? [item.skillId] : [],
      ),
    ),
  ];

  if (skillIds.length === 0) {
    return new Set();
  }

  const courseOf = readSkillCourses({ graph, primaryCourseId: goal.primaryCourseId });
  const courseIds = [...new Set(skillIds.flatMap((id) => courseOf.get(id) ?? []))];

  const [courses, withToolChapters] = await Promise.all([
    prisma.course.findMany({
      select: { id: true, userId: true, visibility: true },
      where: { id: { in: courseIds } },
    }),
    goalUsesTools(goal, blueprint),
  ]);

  const untaught = await Promise.all(
    courses.map((course) =>
      findUntaughtSkills({
        courseId: course.id,
        ownerId: course.visibility === "private" ? course.userId : null,
        skillIds: skillIds.filter((id) => courseOf.get(id) === course.id),
        withToolChapters,
      }),
    ),
  );

  const untaughtIds = new Set(untaught.flat());
  const found = new Set(courses.map((course) => course.id));

  return new Set(
    skillIds.filter((id) => found.has(courseOf.get(id) ?? "") && !untaughtIds.has(id)),
  );
}

/** Workflow bridge: authorize goalId first. Null means no stand-in; taught means nothing needs writing. */
export async function findSkillOutlineNeed({
  goalId,
  skillId,
}: {
  goalId: string;
  skillId: string;
}): Promise<
  { courseId: string; status: "taught" } | { need: CourseOutlineNeed; status: "untaught" } | null
> {
  const standIns = await loadStandIns({ goalId, outlineWindow: null });

  if (!standIns?.skillIds.includes(skillId)) {
    return null;
  }

  const courseOf = readStandInCourses(standIns);

  const courseId = courseOf.get(skillId);

  if (!courseId) {
    return null;
  }

  const [need] = await toOutlineNeeds({
    ...standIns,
    skillIds: standIns.skillIds.filter((id) => courseOf.get(id) === courseId),
  });

  const band = need?.bands.find((item) => item.skills.some((skill) => skill.id === skillId));

  if (!need || !band) {
    return { courseId, status: "taught" };
  }

  return { need: { ...need, bands: [band] }, status: "untaught" };
}

/** Workflow bridge: authorize goalId first; returns courses whose visible reserved time needs foreground outlines. */
export async function listSoonStandInCourseIds({
  days,
  goalId,
}: {
  days: number;
  goalId: string;
}): Promise<string[]> {
  const outlineWindow = await getOutlineWindow({ days, goalId });
  const standIns = await loadStandIns({ goalId, outlineWindow });

  if (!standIns) {
    return [];
  }

  const courseOf = readStandInCourses(standIns);

  return [...new Set(standIns.skillIds.flatMap((id) => courseOf.get(id) ?? []))];
}

/** Workflow bridge: authorize goalId first; includes real lessons and stand-ins still to do within days of the goal's local today. */
export async function listPlanSkillIdsWithin({
  days,
  goalId,
}: {
  days: number;
  goalId: string;
}): Promise<string[]> {
  const outlineWindow = await getOutlineWindow({ days, goalId });

  const items = await prisma.planItem.findMany({
    distinct: ["skillId"],
    select: { skillId: true },
    where: {
      kind: "lesson",
      plan: { goalId },
      ...outlineWindow,
      skillId: { not: null },
      status: "todo",
    },
  });

  return items.flatMap((item) => (item.skillId ? [item.skillId] : []));
}
