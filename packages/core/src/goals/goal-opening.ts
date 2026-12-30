import "server-only";
import { type Course, type CourseLevel, asc, db, matching, sameAs, tables } from "@zoonk/db";
import { loadLanguageStart } from "../language/levels/current-language-level";
import {
  COURSE_ORGANIZATION_SELECT,
  getCourseContentOwner,
} from "../library/_utils/content-organization";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { type CurriculumScope } from "../library/curriculum/curriculum-scope";
import { type GoalOpeningSkill, goalOpeningSkillSchema } from "../library/curriculum/opening-graph";
import { isInRequestScope } from "../library/identity/_utils/exact-match-scope";
import { findChapterStart } from "./_utils/chapter-start";
import { OPENING_LESSON, type OpeningLesson, toOpeningLesson } from "./_utils/opening-lesson";
import { isOpeningStarted } from "./_utils/ready-opening";
import { findOpening, opensOnPlan } from "./find-opening";

export type SavedGoalOpening = { lesson: OpeningLesson; skill: GoalOpeningSkill };

/** The content a build writes: a shared one never starts from a learner's private opening. */
export type OpeningScope = Pick<CurriculumScope, "audience" | "country" | "ownerId">;

function fitOpening({
  course,
  lesson,
  scope: { audience, country },
  skill,
}: {
  course: Pick<Course, "audience" | "country">;
  lesson: OpeningLesson;
  scope: OpeningScope;
  skill: GoalOpeningSkill;
}): SavedGoalOpening | null {
  const countrySpecific = Boolean(course.country) || skill.course.countrySpecific;
  const practitioner = course.audience === "practitioner";

  const fits =
    (skill.audience ?? null) === (audience ?? null) &&
    course.audience === (practitioner ? (audience ?? null) : null) &&
    course.country === (countrySpecific ? (country ?? null) : null);

  return fits
    ? {
        lesson,
        skill: {
          ...skill,
          course: { ...skill.course, countrySpecific, ...(practitioner && { practitioner }) },
        },
      }
    : null;
}

async function findSavedOpening(
  goalId: string,
  scope: OpeningScope,
): Promise<{ lessonId: string | null; saved: SavedGoalOpening | null }> {
  const goal = await db.query.goals.findFirst({
    columns: { openingSkill: true, openingStartedAt: true, userId: true },
    where: { audience: sameAs(scope.audience ?? null), id: goalId },
    with: { openingLesson: { columns: OPENING_LESSON } },
  });

  if (!goal?.openingLesson) {
    return { lessonId: null, saved: null };
  }

  const lesson = await toOpeningLesson(goal.openingLesson, goal.userId);

  // One taken from the goal's own plan, such as an exam's, has no skill.
  const skill = goal.openingSkill ? goalOpeningSkillSchema.parse(goal.openingSkill) : null;

  if (!skill) {
    return { lessonId: lesson.id, saved: null };
  }

  const course = await db.query.courses.findFirst({
    columns: {
      ...COURSE_ORGANIZATION_SELECT.columns,
      audience: true,
      country: true,
      userId: true,
      visibility: true,
    },
    where: { id: skill.course.id },
    with: COURSE_ORGANIZATION_SELECT.with,
  });

  const contentOwner = course && getCourseContentOwner(course);

  // A started opening stays playable, but a build of other content plans without it.
  if (
    !contentOwner ||
    !isInRequestScope({
      contentOwner,
      ownerId: scope.ownerId,
      row: {
        organizationId: contentOwner.organizationId,
        ownerId: course.userId,
        visibility: course.visibility,
      },
    })
  ) {
    return { lessonId: lesson.id, saved: null };
  }

  if (isOpeningStarted(goal)) {
    return { lessonId: lesson.id, saved: { lesson, skill } };
  }

  return { lessonId: lesson.id, saved: fitOpening({ course, lesson, scope, skill }) };
}

/**
 * Internal workflow bridge: the goal's run reads what an earlier run of it saved for the same
 * content country, so a retried run writes the same graph start without writing the opening again.
 */
export async function readSavedGoalOpening(
  goalId: string,
  scope: OpeningScope,
): Promise<SavedGoalOpening | null> {
  const { saved } = await findSavedOpening(goalId, scope);
  return saved;
}

type TaggedChapter = {
  goalSkills: { skillId: string }[];
  lessons: { lesson: { id: string; skills: { skillId: string }[] } }[];
};

/**
 * A chapter's tags say which skills it teaches, not which of its lessons teaches each, so a lesson
 * linked to the skill itself comes first; a chapter tagged with the skill alone opens on its first
 * lesson.
 */
function getSkillStart(chapter: TaggedChapter, skillId: string): string | null {
  const linked = chapter.lessons.find((entry) => entry.lesson.skills.length > 0);

  if (linked) {
    return linked.lesson.id;
  }

  const onlySkill = chapter.goalSkills.every((tag) => tag.skillId === skillId);
  return onlySkill ? (chapter.lessons[0]?.lesson.id ?? null) : null;
}

/**
 * The first lesson the course already teaches the skill in, so the learner's first lesson is one
 * the Library has. Null when no chapter shows which of its lessons teaches the skill.
 */
async function findOpeningLesson({
  courseId,
  skillId,
  userId,
}: {
  courseId: string;
  skillId: string;
  userId: string;
}): Promise<string | null> {
  const visible = libraryRowsVisibleTo(userId);

  const placements = await db.query.courseChapters.findMany({
    columns: {},
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: {
      chapter: { ...visible, goalSkills: { skillId }, outlineStatus: "completed" },
      courseId,
    },
    with: {
      chapter: {
        columns: {},
        with: {
          goalSkills: { columns: { skillId: true } },
          lessons: {
            columns: {},
            orderBy: { position: "asc" },
            where: { lesson: { ...visible, setAsideAt: { isNull: true } } },
            with: {
              lesson: {
                columns: { id: true },
                with: { skills: { columns: { skillId: true }, where: { skillId } } },
              },
            },
          },
        },
      },
    },
  });

  return (
    placements
      .map((placement) => getSkillStart(placement.chapter, skillId))
      .find((lessonId) => lessonId !== null) ?? null
  );
}

/**
 * An opening starts in the band the learner chose. Otherwise a Library skill keeps the band it was
 * written in, whatever band the opening's call named for it.
 */
export async function withLibraryBand({
  courseLevel,
  opening,
}: {
  courseLevel?: CourseLevel;
  opening: GoalOpeningSkill;
}): Promise<GoalOpeningSkill> {
  const saved = courseLevel
    ? null
    : await db.query.skills.findFirst({
        columns: { level: true },
        where: { id: opening.skill.id },
      });

  const level = courseLevel ?? saved?.level ?? opening.skill.level;

  return { ...opening, skill: { ...opening.skill, level } };
}

/** Where a new goal's first lesson is, and the skill its graph starts with. */
export type OpeningStart = { lessonId: string; opening: GoalOpeningSkill };

export async function findBandStart({
  opening,
  userId,
}: {
  opening: GoalOpeningSkill;
  userId: string;
}): Promise<OpeningStart | null> {
  const { course, skill } = opening;

  const start = await findChapterStart({
    userId,
    where: { courseId: course.id, level: skill.level },
  });

  if (!start) {
    return null;
  }

  const { lesson, skill: taught } = start;

  return {
    lessonId: lesson.id,
    opening: {
      course,
      skill: {
        ...taught,
        area: taught.area ?? skill.area,
        key: taught.id === skill.id ? skill.key : taught.key,
      },
    },
  };
}

/**
 * Internal workflow bridge: a subject starts where its band's first chapter does, since every
 * learner of the course shares the band, so a goal that starts the subject opens there once the
 * band has chapters, and its graph starts with that chapter's skill. Otherwise the first lesson
 * that teaches the opening's own skill. Null when the opening's chapter must be written.
 */
export async function findOpeningStart({
  opening,
  startsSubject,
  userId,
}: {
  opening: GoalOpeningSkill;
  startsSubject: boolean;
  userId: string;
}): Promise<OpeningStart | null> {
  const bandStart = startsSubject ? await findBandStart({ opening, userId }) : null;

  if (bandStart) {
    return bandStart;
  }

  const lessonId = await findOpeningLesson({
    courseId: opening.course.id,
    skillId: opening.skill.id,
    userId,
  });

  return lessonId ? { lessonId, opening } : null;
}

/**
 * Internal workflow bridge: `goalId` must come from the goal's own run. The first lesson and skill
 * saved for its country and audience stay the goal's, so a retried or repeated run opens the
 * same ones. A run for an earlier audience cannot replace them.
 */
export async function saveGoalOpening({
  goalId,
  lessonId,
  opening,
  scope,
}: {
  goalId: string;
  lessonId: string;
  opening: GoalOpeningSkill;
  scope: OpeningScope;
}): Promise<SavedGoalOpening | null> {
  const { audience = null } = scope;
  const { lessonId: current, saved } = await findSavedOpening(goalId, scope);

  if (saved) {
    return saved;
  }

  await db
    .update(tables.goals)
    .set({ openingLessonId: lessonId, openingSkill: { ...opening, ...(audience && { audience }) } })
    .where(
      matching.goals({ audience: sameAs(audience), id: goalId, openingLessonId: sameAs(current) }),
    );

  const settled = await findSavedOpening(goalId, scope);
  return settled.saved;
}

async function readOpeningGoal(goalId: string) {
  const goal = await db.query.goals.findFirst({
    where: { id: goalId },
    with: { goalSources: { columns: { sourceId: true }, limit: 1, where: { origin: "upload" } } },
  });

  return goal ? { ...goal, hasMaterial: goal.goalSources.length > 0 } : null;
}

/** Internal workflow bridge: `goalId` must come from the goal's own run. */
export async function findGoalOpening(goalId: string): Promise<OpeningStart | null> {
  const goal = await readOpeningGoal(goalId);
  const found = goal && (await findOpening(goal));
  return found && { lessonId: found.lesson.id, opening: found.skill };
}

/** Internal workflow bridge: `goalId` must come from the goal's own run. */
export async function opensGoalOnPlan(goalId: string): Promise<boolean> {
  const goal = await readOpeningGoal(goalId);

  return Boolean(goal && (await opensOnPlan(goal)));
}

/**
 * Internal workflow bridge: whether the goal's plan starts inside its band, at the first situation
 * tagged A2. `goalId` must come from the goal's own run.
 */
export async function startsInsideBand(goalId: string): Promise<boolean> {
  const goal = await readOpeningGoal(goalId);

  return goal?.kind === "language" && (await loadLanguageStart(goal)) === "A2";
}

/** Internal workflow bridge: `goalId` must come from the goal's own run. */
export async function readStartedGoalOpening(goalId: string): Promise<OpeningStart | null> {
  const goal = await db.query.goals.findFirst({
    where: {
      id: goalId,
      openingLesson: { contentStatus: "completed", setAsideAt: { isNull: true } },
    },
  });

  const opening = goalOpeningSkillSchema.safeParse(goal?.openingSkill).data;

  return goal?.openingLessonId && opening && isOpeningStarted(goal)
    ? { lessonId: goal.openingLessonId, opening }
    : null;
}

/** Internal workflow bridge: `goalId` must come from the goal's own run. */
export async function readOpeningLesson(goalId: string): Promise<OpeningLesson | null> {
  const goal = await db.query.goals.findFirst({
    columns: { userId: true },
    where: { id: goalId },
    with: { openingLesson: { columns: OPENING_LESSON } },
  });

  return goal?.openingLesson ? toOpeningLesson(goal.openingLesson, goal.userId) : null;
}
