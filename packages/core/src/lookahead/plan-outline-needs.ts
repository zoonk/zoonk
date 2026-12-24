import { type Course, type Goal, type Skill, prisma, related } from "@zoonk/db";
import "server-only";
import { findTaughtSkills } from "../library/curriculum/course-outline-state";
import {
  type CourseBandNeed,
  type CourseOutlineNeed,
  toExamSkillAreas,
} from "../library/curriculum/curriculum-scope";
import { type LearnerExamBlueprint, toLearnerExamGoal } from "../library/exams/words/learner-exam";
import { goalUsesTools } from "../plans/_utils/goal-uses-tools";
import { joinOptionSkills } from "../plans/path/option-skills";
import { isStandIn } from "../plans/path/plan-item-rules";
import { type ExistingPlanItem } from "../plans/path/plan-items";
import { parsePlanGraph } from "../plans/path/plan-state";
import { PLAN_COURSE_SCOPE, toPlanCourseScope } from "./plan-course-scope";

type NeedSkill = Pick<Skill, "description" | "id" | "level" | "name">;

const DEFAULT_LEVEL: CourseBandNeed["level"] = "beginner";

async function loadStandIns({
  goalId,
  skillIds,
}: {
  goalId: string;
  skillIds?: readonly string[];
}) {
  const plan = await prisma.orm.public.Plan.where({ goalId })
    .select("graph")
    .include("goal", (goal) =>
      goal
        .select(
          "details",
          "examBlueprintId",
          "kind",
          "language",
          "primaryCourseId",
          "targetLanguage",
        )
        .include("examBlueprint"),
    )
    .include("items", (items) =>
      items
        .where({ kind: "lesson", lessonId: null, status: "todo" })
        .where((item) => (skillIds ? item.skillId.in([...skillIds]) : item.skillId.isNotNull()))
        .orderBy((entry) => entry.position.asc())
        .select("skillId"),
    )
    .first();

  const needed = (plan?.items ?? []).flatMap((item) => (item.skillId ? [item.skillId] : []));

  return plan
    ? {
        goal: await toLearnerExamGoal(related(plan.goal), prisma, "store"),
        graph: plan.graph,
        skillIds: [...new Set(needed)],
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

/** Workflow bridge: authorize goalId first. Returns only wholly untaught skills; partially taught ones need extensions. */
export async function listPlanOutlineNeeds(input: {
  goalId: string;
  skillIds: readonly string[];
}): Promise<CourseOutlineNeed[]> {
  const standIns = await loadStandIns(input);
  return standIns?.skillIds.length ? toOutlineNeeds(standIns) : [];
}

type StandIns = NonNullable<Awaited<ReturnType<typeof loadStandIns>>>;

function readStandInCourses(standIns: StandIns): Map<string, string> {
  return readSkillCourses({
    graph: standIns.graph,
    primaryCourseId: standIns.goal.primaryCourseId,
  });
}

function taughtInPlanCourses({
  courseOf,
  courses,
  skillIds,
  withToolChapters,
}: {
  courseOf: ReadonlyMap<string, string>;
  courses: readonly Pick<Course, "id" | "userId" | "visibility">[];
  skillIds: readonly string[];
  withToolChapters: boolean;
}) {
  const grouped = Map.groupBy(skillIds, (id) => courseOf.get(id));

  return findTaughtSkills({
    courses: courses.map((course) => ({
      courseId: course.id,
      ownerId: course.visibility === "private" ? course.userId : null,
      skillIds: grouped.get(course.id) ?? [],
    })),
    withToolChapters,
  });
}

async function toOutlineNeeds(standIns: StandIns): Promise<CourseOutlineNeed[]> {
  const courseOf = readStandInCourses(standIns);

  const courseIds = [...new Set(standIns.skillIds.flatMap((id) => courseOf.get(id) ?? []))];

  const graphSkills = joinOptionSkills(parsePlanGraph(standIns.graph)).skills;
  const areas = new Map(graphSkills.map((skill) => [skill.skillId, skill.area] as const));

  const [skills, courses, withToolChapters] = await Promise.all([
    prisma.orm.public.Skill.where((row) => row.id.in(standIns.skillIds))
      .select("description", "id", "level", "name")
      .all(),
    prisma.orm.public.Course.where((course) => course.id.in(courseIds))
      .select(...PLAN_COURSE_SCOPE)
      .all(),
    goalUsesTools(standIns.goal),
  ]);

  const ordered = standIns.skillIds.flatMap((id) => skills.find((skill) => skill.id === id) ?? []);

  const taught = await taughtInPlanCourses({
    courseOf,
    courses,
    skillIds: standIns.skillIds,
    withToolChapters,
  });

  const needs = courses.map((course) => {
    const scope = toPlanCourseScope({ course, goal: standIns.goal });

    const bands = toBands({
      areas,
      skills: ordered.filter(
        (skill) => courseOf.get(skill.id) === course.id && !taught.has(skill.id),
      ),
      withToolChapters,
    });

    return {
      bands,
      courseId: course.id,
      scope,
      ...toExamSkillAreas({ scope, skills: graphSkills }),
    };
  });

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
    prisma.orm.public.Course.where((row) => row.id.in(courseIds))
      .select("id", "userId", "visibility")
      .all(),
    goalUsesTools(goal, blueprint),
  ]);

  return taughtInPlanCourses({ courseOf, courses, skillIds, withToolChapters });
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
  const standIns = await loadStandIns({ goalId });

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
