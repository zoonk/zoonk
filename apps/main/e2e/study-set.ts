import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import {
  daysAfterLearnerToday,
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";

const QUESTIONS_PER_SKILL = 2;
const LESSONS_PER_CHAPTER = 3;
const LEGACY_PLAN_START_DAYS_AGO = 7;
const LESSONS_BEFORE_A_MOCK = 15;

type ChapterSpec = { lessons: readonly string[]; title: string };

export const CHAPTERS = [
  {
    lessons: ["Discounts in your head", "Finding the new price", "Comparing discounts"],
    title: "Percentages",
  },
  { lessons: ["Reading a ratio", "Simplifying a ratio", "Scaling a recipe"], title: "Ratios" },
  {
    lessons: ["Finding the average", "Comparing averages", "Reading the median"],
    title: "Averages",
  },
] as const;

async function createChapter({ lessons, title, written }: ChapterSpec & { written: boolean }) {
  const [chapter, skill] = await Promise.all([
    libraryChapterFixture({ title }),
    skillFixture({ name: `${title} ${randomUUID()}` }),
  ]);

  const [items, rows] = await Promise.all([
    Promise.all(
      Array.from({ length: QUESTIONS_PER_SKILL }, () =>
        itemFixture({
          content: choiceItemContent(`${title}: ${randomUUID()}?`),
          skillId: skill.id,
        }),
      ),
    ),
    Promise.all(
      lessons.map(async (name, position) => {
        const attrs = {
          canDo: `You'll use what ${name} teaches`,
          estimatedMinutes: 3,
          homeChapterId: chapter.id,
          title: name,
        };

        const playable = written
          ? await playableLessonFixture({ lesson: attrs, steps: ["check"] })
          : null;

        const lesson = playable?.lesson ?? (await libraryLessonFixture(attrs));

        await Promise.all([
          chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
          lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        ]);

        return lesson;
      }),
    ),
  ]);

  return { chapter, items, lessons: rows, skill };
}

type LessonRow = { chapterId: string; lessonId: string; skillId: string; titleSnapshot: string };

function utcDay(days: number) {
  return daysAfterLearnerToday({ days, timeZone: "UTC" });
}

/** The previous release saved a path with a fight at each phase's end and no stages. */
async function writeEarlierPlan({
  goalId,
  planId,
  practiceItems,
  rows,
  userId,
}: {
  goalId: string;
  planId: string;
  practiceItems: readonly string[];
  rows: readonly LessonRow[];
  userId: string;
}) {
  const withdrawn = rows[1];

  if (!withdrawn) {
    throw new Error("The earlier plan needs a withdrawn lesson");
  }

  const past = utcDay(-1);

  const [session] = await Promise.all([
    studySessionFixture({ goalId, localDate: past, startedAt: past, userId }),
    prisma.lesson.update({ data: { setAsideAt: past }, where: { id: withdrawn.lessonId } }),
    ...rows.map((row, position) => planItemFixture({ ...row, planId, position, stage: null })),
    planItemFixture({
      kind: "boss",
      planId,
      position: rows.length,
      stage: null,
      titleSnapshot: "Everyday maths",
    }),
  ]);

  await studySessionBlockFixture({
    completedAt: past,
    kind: "practice",
    payload: { itemIds: [...practiceItems] },
    sessionId: session.id,
    startedAt: past,
    status: "completed",
  });
}

type StudySetOptions = {
  goal?: Omit<Parameters<typeof goalFixture>[0], "userId">;
  legacy?: boolean;
  written?: boolean;
};

function closerAfter(chapter: number, rows: readonly LessonRow[]) {
  const first = rows[chapter * LESSONS_PER_CHAPTER];
  const facts = { firstLessonKey: `lesson:${first?.lessonId}` };
  const last = chapter === CHAPTERS.length - 1;

  return {
    kind: last ? ("boss" as const) : ("practice" as const),
    titleSnapshot: "",
    ...(!last && { facts }),
  };
}

/** One stage of three blocks: a chapter's lessons, then what closes them. */
async function writePath({ planId, rows }: { planId: string; rows: readonly LessonRow[] }) {
  const items = CHAPTERS.flatMap((_, chapter) => [
    ...rows.slice(chapter * LESSONS_PER_CHAPTER, (chapter + 1) * LESSONS_PER_CHAPTER),
    closerAfter(chapter, rows),
  ]);

  await Promise.all(items.map((item, position) => planItemFixture({ ...item, planId, position })));
}

/** A path through three chapters of three lessons. */
export async function createStudySet({
  goal: goalAttrs,
  legacy = false,
  written = true,
}: StudySetOptions = {}) {
  const [user, chapters] = await Promise.all([
    createE2EUser(getBaseURL()),
    Promise.all(CHAPTERS.map((chapter) => createChapter({ ...chapter, written }))),
  ]);

  const legacyStart = legacy ? utcDay(-LEGACY_PLAN_START_DAYS_AGO) : null;

  const goal = await goalFixture({
    ...(legacyStart && { createdAt: legacyStart, planRevealedAt: legacyStart }),
    timezone: "UTC",
    title: `E2E maths ${uniqueTag()}`,
    userId: user.id,
    ...goalAttrs,
    details: { placementDeclined: true, ...goalAttrs?.details },
  });

  const [plan] = await Promise.all([
    planFixture({
      goalId: goal.id,
      graph: {
        skills: plannedSkills(
          chapters.map(({ lessons, skill }) => ({ ...skill, lessons: lessons.length })),
        ),
      },
      inputsKey: legacy ? "path:e2e" : "stages:e2e",
      ...(legacyStart && {
        generatedAt: legacyStart,
        settings: {
          pace: { factor: 1, source: "typical" },
          startDate: legacyStart.toISOString().slice(0, 10),
        },
      }),
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  const rows = chapters.flatMap(({ chapter, lessons, skill }) =>
    lessons.map((lesson) => ({
      chapterId: chapter.id,
      lessonId: lesson.id,
      skillId: skill.id,
      titleSnapshot: lesson.title,
    })),
  );

  if (legacy) {
    await writeEarlierPlan({
      goalId: goal.id,
      planId: plan.id,
      practiceItems: chapters[0]?.items.map(({ id }) => id) ?? [],
      rows,
      userId: user.id,
    });
  } else {
    await writePath({ planId: plan.id, rows });
  }

  const lesson = chapters[0]?.lessons[0];

  if (!lesson) {
    throw new Error("The path needs its first lesson");
  }

  return { chapters, goal, lesson, plan, user };
}

export function findTodayStart(page: Page) {
  const name = /^(?:Start|Continue)$/u;
  const main = page.getByRole("main");
  return main.getByRole("button", { name }).or(main.getByRole("link", { name }));
}

/** Two blocks' lessons have been studied; the second block's practice is still to do. */
export async function seedPracticeStop(goalId: string) {
  const items = await prisma.planItem.findMany({
    orderBy: { position: "asc" },
    where: { plan: { goalId } },
  });

  const practice = items.findLast((item) => item.kind === "practice");

  await prisma.planItem.updateMany({
    data: { completedAt: new Date(), status: "done" },
    where: { plan: { goalId }, position: { lt: practice?.position ?? 0 } },
  });
}

/** A full mock exam the learner asked for today. */
export async function seedDatedMock(goalId: string) {
  const from = utcDay(0).toISOString().slice(0, "YYYY-MM-DD".length);

  await prisma.plan.update({
    data: { settings: { mocks: { turns: [{ day: null, from, id: randomUUID() }] } } },
    where: { goalId },
  });
}

/** Enough lessons studied before the path's own for the first mock to be due. */
export async function seedMockStop(goalId: string) {
  const [plan, lessons] = await Promise.all([
    prisma.plan.findUniqueOrThrow({ where: { goalId } }),
    Promise.all(
      Array.from({ length: LESSONS_BEFORE_A_MOCK }, (_, index) =>
        libraryLessonFixture({ title: `Studied lesson ${index + 1}` }),
      ),
    ),
  ]);

  await prisma.planItem.createMany({
    data: lessons.map((lesson, index) => ({
      completedAt: new Date(),
      kind: "lesson" as const,
      lessonId: lesson.id,
      planId: plan.id,
      position: index - LESSONS_BEFORE_A_MOCK,
      stage: 0,
      status: "done" as const,
      titleSnapshot: lesson.title,
    })),
  });
}
