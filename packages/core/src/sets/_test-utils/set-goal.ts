import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { mockSession } from "../../_test-utils/mock-session";

/** Wednesday, so a test's week and day never start on a boundary. */
export const SET_NOW = new Date("2026-09-30T12:00:00Z");
export const SET_TODAY = new Date("2026-09-30T00:00:00Z");
export const SET_ZONE = "UTC";

/** Well before the tests' clock, so what a fixture's learner did before today is the goal's own. */
const GOAL_CREATED_AT = new Date("2026-08-01T12:00:00Z");

type GoalAttrs = Omit<Parameters<typeof goalFixture>[0], "userId">;

type ChapterSpec = { area?: string; lessons: number; phase?: number; title: string };

async function chapterFixture({
  area,
  lessons,
  ownQuestionsOnly,
  phase = 0,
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

  return { area, chapter, phase, rows };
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
 * skill of its own that has questions. Every phase ends with its challenge.
 */
export async function setGoalFixture({
  chapters = [
    { lessons: 6, title: "How shares work" },
    { lessons: 3, title: "Picking dividend payers" },
  ],
  goal: goalAttrs,
  inputsKey = "path:test",
  ownQuestionsOnly = false,
  signIn = true,
}: {
  chapters?: ChapterSpec[];
  goal?: GoalAttrs;
  /** Null for a plan the previous release laid out on dates. */
  inputsKey?: string | null;
  /** The only question on each skill is its lesson's own check, as right after a lesson is written. */
  ownQuestionsOnly?: boolean;
  signIn?: boolean;
} = {}) {
  const user = await userFixture();

  const goal = await goalFixture({
    createdAt: GOAL_CREATED_AT,
    details: { placementDeclined: true },
    timezone: SET_ZONE,
    userId: user.id,
    ...goalAttrs,
  });

  const built = await Promise.all(
    chapters.map((chapter) => chapterFixture({ ...chapter, ownQuestionsOnly })),
  );

  const phases = [...new Set(built.map((chapter) => chapter.phase))].toSorted((a, b) => a - b);

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      phases: phases.map((phase) => ({ milestone: null, name: `Phase ${phase + 1}` })),
      skills: built.flatMap(({ area, phase, rows }) =>
        rows.map(({ skill }) => ({
          area: area ?? null,
          lessons: 1,
          name: skill.name,
          phase,
          skillId: skill.id,
          weight: null,
        })),
      ),
    },
    inputsKey,
    phases: phases.map((phase) => ({ name: `Phase ${phase + 1}` })),
  });

  const ordered = phases.flatMap((phase) => [
    ...built
      .filter((chapter) => chapter.phase === phase)
      .flatMap(({ chapter, rows }) =>
        rows.map(({ lesson, skill }) => ({
          chapterId: chapter.id,
          kind: "lesson" as const,
          lessonId: lesson.id,
          phase,
          skillId: skill.id,
          titleSnapshot: lesson.title,
        })),
      ),
    { kind: "boss" as const, phase, titleSnapshot: `Phase ${phase + 1}` },
  ]);

  const items = await Promise.all(
    ordered.map((item, position) => planItemFixture({ ...item, planId: plan.id, position })),
  );

  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

  if (signIn) {
    mockSession(user.id);
  }

  return {
    chapters: built,
    goal,
    items,
    lessons: built.flatMap(({ rows }) => rows.map(({ lesson }) => lesson)),
    plan,
    skills: built.flatMap(({ rows }) => rows.map(({ skill }) => skill)),
    user,
  };
}

export function findOpenSet(goalId: string) {
  return prisma.goalSet.findFirst({
    include: { stops: { orderBy: { position: "asc" } } },
    where: { finishedAt: null, goalId },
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

/**
 * Sets a goal has already finished, oldest first, so its next one is the set after them. Each holds
 * one studied lesson unless `skipped`, which leaves it as a set the learner skipped whole.
 */
export async function finishedSets({
  count,
  goalId,
  skipped = false,
}: {
  count: number;
  goalId: string;
  skipped?: boolean;
}) {
  const before = await prisma.goalSet.count({ where: { goalId, kind: "lessons" } });

  await Promise.all(
    Array.from({ length: count }, (_, index) =>
      prisma.goalSet.create({
        data: {
          finishedAt: new Date(SET_NOW.getTime() - (count - index) * MS_PER_MINUTE),
          goalId,
          number: before + index + 1,
          openedAt: new Date(SET_NOW.getTime() - (count - index + 1) * MS_PER_MINUTE),
          phase: 0,
          stops: {
            create: [
              {
                finishedAt: SET_NOW,
                key: `lesson:earlier-${before + index + 1}`,
                kind: "lesson",
                position: 0,
                status: skipped ? "skipped" : "done",
              },
            ],
          },
          title: "Earlier",
        },
      }),
    ),
  );
}
