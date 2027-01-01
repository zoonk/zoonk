import {
  type Course,
  type CourseLevel,
  type Filter,
  type Goal,
  asc,
  db,
  matching,
  tables,
} from "@zoonk/db";
import "server-only";
import { PLAN_COURSE_SCOPE_SELECT, toPlanCourseScope } from "../../lookahead/plan-course-scope";
import { goalUsesTools } from "../../plans/_utils/goal-uses-tools";
import { loadGoalPlannerLessons } from "../../plans/_utils/planner-lessons";
import { joinOptionSkills } from "../../plans/path/option-skills";
import { type PlanGraphSkill, parsePlanGraph } from "../../plans/path/plan-state";
import { getStandInLessons } from "../../plans/path/plan-units";
import { CHAPTER_LESSONS } from "../../plans/path/stand-in-size";
import { libraryRowsFor } from "../_utils/library-visibility";
import { needsTool } from "../chapters/chapter-tools";
import { WITH_EXAM } from "../exams/exam-reading";
import { toLearnerExamGoal } from "../exams/words/learner-exam";
import { type PrivateTo } from "../private-to";
import {
  type CourseBandNeed,
  type CourseOutlineNeed,
  type GoalSkillRef,
  type SkillExtension,
  toExamSkillAreas,
} from "./curriculum-scope";

type SkillChapter = { chapterId: string; lessons: string[]; title: string };

export type ExtensionPlan = {
  afterChapterId: string;
  chapters: SkillChapter[];
  lessons: number;
  level: CourseLevel;
  skill: GoalSkillRef;
};

type Placement = Awaited<ReturnType<typeof loadSkillPlacements>>[number];

type WantedExtension = Pick<SkillExtension, "lessons" | "skill"> & { afterChapterId?: string };

function loadSkillPlacements({
  courseId,
  readers,
  skillIds,
}: {
  courseId: string;
  readers: PrivateTo;
  skillIds: readonly string[];
}) {
  const visible = libraryRowsFor(readers);
  const inSkills = { skillId: { in: [...skillIds] } } satisfies Filter<"chapterSkills">;

  return db.query.courseChapters.findMany({
    columns: { chapterId: true, level: true },
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: {
      chapter: {
        ...visible,
        OR: [{ goalSkills: inSkills }, { lessons: { lesson: { skills: inSkills } } }],
      },
      courseId,
    },
    with: {
      chapter: {
        columns: { title: true, tools: true },
        with: {
          goalSkills: { columns: { skillId: true }, where: inSkills },
          lessons: {
            columns: {},
            orderBy: { position: "asc" },
            where: { lesson: { ...visible, setAsideAt: { isNull: true } } },
            with: {
              lesson: {
                columns: { title: true },
                with: { skills: { columns: { skillId: true }, where: inSkills } },
              },
            },
          },
        },
      },
    },
  });
}

function getSkillLessons({ placement, skillId }: { placement: Placement; skillId: string }) {
  const lessons = placement.chapter.lessons.map((entry) => entry.lesson);

  const tagged = placement.chapter.goalSkills.some((skill) => skill.skillId === skillId);

  return tagged
    ? lessons
    : lessons.filter((lesson) => lesson.skills.some((skill) => skill.skillId === skillId));
}

function planExtension({
  extension,
  placements,
}: {
  extension: WantedExtension;
  placements: readonly Placement[];
}): ExtensionPlan[] {
  const teaching = placements
    .map((placement) => ({
      lessons: getSkillLessons({ placement, skillId: extension.skill.id }),
      placement,
    }))
    .filter((entry) => entry.lessons.length > 0);

  const last = teaching.at(-1);

  const extendedSince =
    extension.afterChapterId !== undefined &&
    extension.afterChapterId !== last?.placement.chapterId;

  if (!last || extension.lessons <= 0 || extendedSince) {
    return [];
  }

  return [
    {
      afterChapterId: last.placement.chapterId,
      chapters: teaching.map((entry) => ({
        chapterId: entry.placement.chapterId,
        lessons: entry.lessons.map((lesson) => lesson.title),
        title: entry.placement.chapter.title,
      })),
      lessons: Math.min(extension.lessons, CHAPTER_LESSONS),
      level: last.placement.level,
      skill: extension.skill,
    },
  ];
}

/** Internal workflow bridge: derive the owner from the course the authorized goal's plan uses. */
export async function planSkillExtensions({
  courseId,
  extensions,
  readers,
  withToolChapters = true,
}: {
  courseId: string;
  extensions: readonly WantedExtension[];
  readers: PrivateTo;
  withToolChapters?: boolean;
}): Promise<ExtensionPlan[]> {
  if (extensions.length === 0) {
    return [];
  }

  const placements = await loadSkillPlacements({
    courseId,
    readers,
    skillIds: extensions.map((extension) => extension.skill.id),
  });

  const usable = placements.filter((at) => withToolChapters || !needsTool(at.chapter.tools));

  return extensions.flatMap((extension) => planExtension({ extension, placements: usable }));
}

async function loadSoonStandInSkillIds(input: { goalId: string; skillIds: readonly string[] }) {
  const items = await db
    .selectDistinct({ skillId: tables.planItems.skillId })
    .from(tables.planItems)
    .where(
      matching.planItems({
        chapterId: { isNull: true },
        kind: "lesson",
        lessonId: { isNull: true },
        plan: { goalId: input.goalId },
        skillId: { in: [...input.skillIds] },
        status: "todo",
      }),
    );

  return new Set(items.flatMap((item) => (item.skillId ? [item.skillId] : [])));
}

type ExtensionCourse = Pick<
  Course,
  "audience" | "id" | "language" | "organizationId" | "targetLanguage" | "userId" | "visibility"
>;

function groupByBand({
  extensions,
  plans,
  withToolChapters,
}: {
  extensions: readonly WantedExtension[];
  plans: readonly ExtensionPlan[];
  withToolChapters: boolean;
}) {
  const levels = [...new Set(plans.map((plan) => plan.level))];

  return levels.map((level): CourseBandNeed => ({
    extend: plans
      .filter((plan) => plan.level === level)
      .flatMap((plan) =>
        extensions
          .filter((extension) => extension.skill.id === plan.skill.id)
          .map((extension) => ({ ...extension, afterChapterId: plan.afterChapterId })),
      ),
    level,
    skills: [],
    withToolChapters,
  }));
}

async function toCourseRequest({
  course,
  extensions,
  goal,
  planGraphSkills,
  withToolChapters,
}: {
  course: ExtensionCourse;
  planGraphSkills: readonly PlanGraphSkill[];
  extensions: readonly WantedExtension[];
  goal: Parameters<typeof toPlanCourseScope>[0]["goal"];
  withToolChapters: boolean;
}): Promise<CourseOutlineNeed[]> {
  const scope = toPlanCourseScope({ course, goal });

  const plans = await planSkillExtensions({
    courseId: course.id,
    extensions,
    readers: scope,
    withToolChapters,
  });

  const bands = groupByBand({ extensions, plans, withToolChapters });
  const areas = toExamSkillAreas({ scope, skills: planGraphSkills });

  return plans.length > 0 ? [{ bands, courseId: course.id, scope, ...areas }] : [];
}

function getSkillCourseId({
  goal,
  skill,
}: {
  goal: Pick<Goal, "primaryCourseId">;
  skill: PlanGraphSkill;
}): string | null {
  return skill.courseIds?.[0] ?? goal.primaryCourseId;
}

/** Internal workflow bridge: authorize goalId first. */
export async function listSkillExtensions({
  goalId,
  skillIds,
}: {
  goalId: string;
  skillIds: readonly string[];
}): Promise<CourseOutlineNeed[]> {
  const goal = await db.query.goals.findFirst({
    columns: {
      details: true,
      examBlueprintId: true,
      kind: true,
      language: true,
      primaryCourseId: true,
      status: true,
      targetLanguage: true,
      userId: true,
    },
    where: { id: goalId },
    with: { examBlueprint: { with: WITH_EXAM }, plan: { columns: { graph: true } } },
  });

  if (!goal?.plan || goal.status !== "active") {
    return [];
  }

  const graph = parsePlanGraph(goal.plan.graph);
  const soon = await loadSoonStandInSkillIds({ goalId, skillIds });
  const graphSkills = graph.skills.filter((skill) => soon.has(skill.skillId));

  const courseIds = [
    ...new Set(graphSkills.flatMap((skill) => getSkillCourseId({ goal, skill }) ?? [])),
  ];

  if (courseIds.length === 0) {
    return [];
  }

  const [courses, skills, withToolChapters, lessons] = await Promise.all([
    db.query.courses.findMany({
      ...PLAN_COURSE_SCOPE_SELECT,
      where: { id: { in: [...courseIds] } },
    }),
    db.query.skills.findMany({
      columns: { description: true, id: true, name: true },
      where: { id: { in: [...soon] } },
    }),
    goalUsesTools(goal),
    loadGoalPlannerLessons({ goal, graph, userId: goal.userId }),
  ]);

  const standIns = getStandInLessons({ lessons, skills: graph.skills });

  const localized = await toLearnerExamGoal(goal, db, "store");

  const requests = await Promise.all(
    courses.map((course) =>
      toCourseRequest({
        course,
        extensions: graphSkills
          .filter((graphSkill) => getSkillCourseId({ goal, skill: graphSkill }) === course.id)
          .flatMap((graphSkill) =>
            skills
              .filter((skill) => skill.id === graphSkill.skillId)
              .map((skill) => ({
                lessons: standIns.get(skill.id) ?? 0,
                skill: { ...skill, area: graphSkill.area, key: skill.id },
              })),
          ),
        goal: localized,
        planGraphSkills: joinOptionSkills(graph).skills,
        withToolChapters,
      }),
    ),
  );

  return requests.flat();
}
