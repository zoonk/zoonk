import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import {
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

const QUESTIONS_PER_SKILL = 2;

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

type StudySetOptions = {
  goal?: Omit<Parameters<typeof goalFixture>[0], "userId">;
  legacy?: boolean;
  written?: boolean;
};

/** A path through three chapters of three lessons. Only the later sets have a closing activity. */
export async function createStudySet({
  goal: goalAttrs,
  legacy = false,
  written = true,
}: StudySetOptions = {}) {
  const [user, chapters] = await Promise.all([
    createE2EUser(getBaseURL()),
    Promise.all(CHAPTERS.map((chapter) => createChapter({ ...chapter, written }))),
  ]);

  const goal = await goalFixture({
    timezone: "UTC",
    title: `E2E maths ${uniqueTag()}`,
    userId: user.id,
    ...goalAttrs,
    details: { placementDeclined: true, ...goalAttrs?.details },
  });

  const phase = { milestone: null, name: "Everyday maths" };

  const [plan] = await Promise.all([
    planFixture({
      goalId: goal.id,
      graph: {
        phases: [phase],
        skills: plannedSkills(
          chapters.map(({ lessons, skill }) => ({ ...skill, lessons: lessons.length })),
        ),
      },
      inputsKey: legacy ? "dated-layout" : "path:e2e",
      phases: [phase],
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

  if (!legacy) {
    await Promise.all([
      ...rows.map((row, position) => planItemFixture({ ...row, planId: plan.id, position })),
      planItemFixture({
        kind: "boss",
        planId: plan.id,
        position: rows.length,
        titleSnapshot: phase.name,
      }),
    ]);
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

/** Two sets of lessons have been studied; the second set's practice is still to do. */
export async function seedPracticeStop(goalId: string) {
  const items = await prisma.planItem.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", plan: { goalId } },
  });

  const lessonsPerSet = CHAPTERS[0].lessons.length;
  const studied = items.slice(0, lessonsPerSet * 2);
  const now = new Date();

  await prisma.$transaction([
    prisma.planItem.updateMany({
      data: { completedAt: now, status: "done" },
      where: { id: { in: studied.map((item) => item.id) } },
    }),
    ...[0, 1].map((index) =>
      prisma.goalSet.create({
        data: {
          finishedAt: index === 0 ? now : null,
          goalId,
          number: index + 1,
          phase: 0,
          stops: {
            create: [
              ...studied
                .slice(index * 3, index * 3 + 3)
                .map((item, position) => ({
                  finishedAt: now,
                  key: `lesson:${item.lessonId}`,
                  kind: "lesson" as const,
                  lessonId: item.lessonId,
                  planItemId: item.id,
                  position,
                  status: "done" as const,
                  titleSnapshot: item.titleSnapshot,
                })),
              ...(index === 1
                ? [{ key: "practice", kind: "practice" as const, position: lessonsPerSet }]
                : []),
            ],
          },
          title: CHAPTERS[index]?.title,
        },
      }),
    ),
  ]);
}

export async function seedMockStop(goalId: string) {
  return prisma.goalSet.create({
    data: {
      goalId,
      kind: "mock",
      number: 5,
      phase: 0,
      stops: { create: { key: "mock", kind: "mock", position: 0 } },
    },
  });
}
