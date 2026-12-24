import { type Course, type CourseLevel, type Goal, and, or, prisma, related } from "@zoonk/db";
import "server-only";
import { PLAN_COURSE_SCOPE, toPlanCourseScope } from "../../lookahead/plan-course-scope";
import { goalUsesTools } from "../../plans/_utils/goal-uses-tools";
import { loadGoalPlannerLessons } from "../../plans/_utils/planner-lessons";
import { joinOptionSkills } from "../../plans/path/option-skills";
import { type PlanGraphSkill, parsePlanGraph } from "../../plans/path/plan-state";
import { getStandInLessons } from "../../plans/path/plan-units";
import { CHAPTER_LESSONS } from "../../plans/path/stand-in-size";
import { libraryRowsFor } from "../_utils/library-visibility";
import { needsTool } from "../chapters/chapter-tools";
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

async function loadSkillPlacements({
  courseId,
  readers,
  skillIds,
}: {
  courseId: string;
  readers: PrivateTo;
  skillIds: readonly string[];
}) {
  const isVisible = libraryRowsFor(readers);
  const wanted = [...skillIds];

  const placements = await prisma.orm.public.CourseChapter.where({ courseId })
    .where((placement) =>
      placement.chapter.some((chapter) =>
        and(
          isVisible(chapter),
          or(
            chapter.goalSkills.some((tag) => tag.skillId.in(wanted)),
            chapter.lessons.some((placed) =>
              placed.lesson.some((lesson) => lesson.skills.some((tag) => tag.skillId.in(wanted))),
            ),
          ),
        ),
      ),
    )
    .orderBy([(placement) => placement.level.asc(), (placement) => placement.position.asc()])
    .select("chapterId", "level")
    .include("chapter", (chapter) =>
      chapter
        .select("title", "tools")
        .include("goalSkills", (tags) =>
          tags.where((tag) => tag.skillId.in(wanted)).select("skillId"),
        )
        .include("lessons", (placed) =>
          placed
            .where((row) =>
              row.lesson.some((lesson) => and(isVisible(lesson), lesson.setAsideAt.isNull())),
            )
            .orderBy((row) => row.position.asc())
            .select("lessonId")
            .include("lesson", (lesson) =>
              lesson
                .select("id", "title")
                .include("skills", (tags) =>
                  tags.where((tag) => tag.skillId.in(wanted)).select("skillId"),
                ),
            ),
        ),
    )
    .all();

  return placements.map(({ chapter, ...placement }) => {
    const { lessons, ...placed } = related(chapter);

    return {
      ...placement,
      chapter: { ...placed, lessons: lessons.map(({ lesson }) => related(lesson)) },
    };
  });
}

function getSkillLessons({ placement, skillId }: { placement: Placement; skillId: string }) {
  const { goalSkills, lessons } = placement.chapter;
  const tagged = goalSkills.some((skill) => skill.skillId === skillId);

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
  const items = await prisma.orm.public.PlanItem.where({
    chapterId: null,
    kind: "lesson",
    lessonId: null,
    status: "todo",
  })
    .where((item) =>
      and(item.plan.some({ goalId: input.goalId }), item.skillId.in([...input.skillIds])),
    )
    .distinct("skillId")
    .select("skillId")
    .all();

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
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select(
      "details",
      "examBlueprintId",
      "kind",
      "language",
      "primaryCourseId",
      "status",
      "targetLanguage",
      "userId",
    )
    .include("examBlueprint")
    .include("plan", (plan) => plan.select("graph"))
    .first();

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
    prisma.orm.public.Course.where((course) => course.id.in(courseIds))
      .select(...PLAN_COURSE_SCOPE)
      .all(),
    prisma.orm.public.Skill.where((row) => row.id.in([...soon]))
      .select("description", "id", "name")
      .all(),
    goalUsesTools(goal),
    loadGoalPlannerLessons({ goal, graph, userId: goal.userId }),
  ]);

  const standIns = getStandInLessons({ lessons, skills: graph.skills });

  const localized = await toLearnerExamGoal(goal, prisma, "store");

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
