import { type PlanItemStatus, prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { mockSession } from "../../_test-utils/mock-session";
import { refreshGoalPath } from "../../plans/refresh-goal-path";

/** Wednesday, so a test's week and day never start on a boundary. */
export const PATH_NOW = new Date("2026-09-30T12:00:00Z");
export const PATH_TODAY = new Date("2026-09-30T00:00:00Z");
export const PATH_ZONE = "UTC";

/** Well before the tests' clock, so what a fixture's learner did before today is the goal's own. */
const GOAL_CREATED_AT = new Date("2026-08-01T12:00:00Z");

type GoalAttrs = Omit<Parameters<typeof goalFixture>[0], "userId">;

type ChapterSpec = { area?: string; lessons: number; round?: number; title: string };

async function chapterFixture({
  area,
  lessons,
  ownQuestionsOnly,
  round = 0,
  title,
}: ChapterSpec & { ownQuestionsOnly: boolean }) {
  const chapter = await libraryChapterFixture({ title });

  const rows = await Promise.all(
    Array.from({ length: lessons }, async (_, position) => {
      const [{ lesson, steps }, skill] = await Promise.all([
        playableLessonFixture({
          lesson: {
            description: `What lesson ${position + 1} of ${title} teaches.`,
            estimatedMinutes: 4,
            homeChapterId: chapter.id,
            title: `${title} ${position + 1}`,
          },
          steps: ["explanation", "check"],
        }),
        skillFixture({ name: `${title} skill ${position + 1}` }),
      ]);

      await Promise.all([
        chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
        lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        ownQuestionsOnly
          ? askedItemFixture({ skillId: skill.id, steps })
          : Promise.all(
              Array.from({ length: 3 }, () =>
                itemFixture({ content: choiceItemContent(), skillId: skill.id }),
              ),
            ),
      ]);

      return { lesson, skill, steps };
    }),
  );

  return { area, chapter, round, rows };
}

/** The lesson's check as a bank question, as saving a lesson's content stores it. */
async function askedItemFixture({
  skillId,
  steps,
}: {
  skillId: string;
  steps: readonly { id: string; kind: string }[];
}) {
  const item = await itemFixture({ content: choiceItemContent(), skillId });

  await prisma.step.updateMany({
    data: { itemId: item.id, skillId },
    where: { id: { in: steps.flatMap((step) => (step.kind === "check" ? [step.id] : [])) } },
  });
}

/**
 * A learner's goal whose plan is a path of chapters with written lessons, each lesson teaching a
 * skill of its own that has questions. The path is the one the plan's own builder saves.
 */
export async function pathGoalFixture({
  chapters = [
    { lessons: 6, title: "How shares work" },
    { lessons: 3, title: "Picking dividend payers" },
  ],
  goal: goalAttrs,
  ownQuestionsOnly = false,
  saved = true,
  signIn = true,
}: {
  chapters?: ChapterSpec[];
  goal?: GoalAttrs;
  /** The only question on each skill is its lesson's own check, as right after a lesson is written. */
  ownQuestionsOnly?: boolean;
  /** False for a plan saved before stages, which is read through the path it becomes. */
  saved?: boolean;
  signIn?: boolean;
} = {}) {
  const user = await userFixture();

  const goal = await goalFixture({
    createdAt: GOAL_CREATED_AT,
    details: { placementDeclined: true },
    timezone: PATH_ZONE,
    userId: user.id,
    ...goalAttrs,
  });

  const built = await Promise.all(
    chapters.map((chapter) => chapterFixture({ ...chapter, ownQuestionsOnly })),
  );

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: built.flatMap(({ area, round, rows }) =>
        rows.map(({ skill }) => ({
          area: area ?? null,
          lessons: 1,
          name: skill.name,
          round,
          skillId: skill.id,
          weight: null,
        })),
      ),
    },
    inputsKey: null,
  });

  const rows = built.flatMap(({ chapter, rows: lessons }) =>
    lessons.map(({ lesson, skill }) => ({ chapterId: chapter.id, lesson, skill })),
  );

  await Promise.all(
    rows.map(({ chapterId, lesson, skill }, position) =>
      planItemFixture({
        chapterId,
        lessonId: lesson.id,
        planId: plan.id,
        position,
        skillId: skill.id,
        stage: null,
        titleSnapshot: lesson.title,
      }),
    ),
  );

  if (saved) {
    await refreshGoalPath({ goalId: goal.id });
  }

  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

  if (signIn) {
    mockSession(user.id);
  }

  return {
    chapters: built,
    goal,
    items: await listItems(plan.id),
    lessons: rows.map(({ lesson }) => lesson),
    plan: await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } }),
    skills: rows.map(({ skill }) => skill),
    user,
  };
}

export function listItems(planId: string) {
  return prisma.planItem.findMany({ orderBy: { position: "asc" }, where: { planId } });
}

export async function settleItems({
  ids,
  status = "done",
}: {
  ids: readonly string[];
  status?: PlanItemStatus;
}) {
  await prisma.planItem.updateMany({
    data: { completedAt: status === "done" ? PATH_NOW : null, status },
    where: { id: { in: [...ids] } },
  });
}

export async function studiedLessonsFixture({ count, goalId }: { count: number; goalId: string }) {
  const [plan, lessons] = await Promise.all([
    prisma.plan.findUniqueOrThrow({ where: { goalId } }),
    Promise.all(Array.from({ length: count }, () => libraryLessonFixture())),
  ]);

  await prisma.planItem.createMany({
    data: lessons.map((lesson, index) => ({
      completedAt: PATH_NOW,
      kind: "lesson" as const,
      lessonId: lesson.id,
      planId: plan.id,
      position: index - count,
      stage: 0,
      status: "done" as const,
      titleSnapshot: lesson.title,
    })),
  });
}

/** The element a test's fixture is known to hold, so the test reads without a fallback. */
export function pick<Row>(rows: readonly Row[], index: number): Row {
  const row = rows[index];

  if (row === undefined) {
    throw new Error(`The fixture has no element ${index}`);
  }

  return row;
}
