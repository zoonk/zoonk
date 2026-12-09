import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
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

const QUESTIONS_PER_SKILL = 2;

type ChapterSpec = { lesson: string; title: string };

async function createChapter({ lesson: name, title, written }: ChapterSpec & { written: boolean }) {
  const chapter = await libraryChapterFixture({ title });

  const attrs = {
    canDo: `You'll use what ${name} teaches`,
    estimatedMinutes: 3,
    homeChapterId: chapter.id,
    title: name,
  };

  const [lesson, skill] = await Promise.all([
    written
      ? playableLessonFixture({ lesson: attrs, steps: ["check"] }).then((made) => made.lesson)
      : libraryLessonFixture(attrs),
    skillFixture({ name: `${title} ${randomUUID()}` }),
  ]);

  await Promise.all([
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    ...Array.from({ length: QUESTIONS_PER_SKILL }, () =>
      itemFixture({ content: choiceItemContent(`${title}: ${randomUUID()}?`), skillId: skill.id }),
    ),
  ]);

  return { chapterId: chapter.id, lesson, skill };
}

const CHAPTERS: ChapterSpec[] = [
  { lesson: "Discounts in your head", title: "Percentages" },
  { lesson: "Reading a ratio", title: "Ratios" },
  { lesson: "Finding the average", title: "Averages" },
];

/**
 * A learner whose plan is a path of three chapters, each a set of one lesson. The first set ends with
 * its lesson and the second with a practice of two questions, as core closes them.
 */
export async function createStudySet({ written = true }: { written?: boolean } = {}) {
  const user = await createE2EUser(getBaseURL());

  const [goal, rows] = await Promise.all([
    goalFixture({
      details: { placementDeclined: true },
      timezone: "UTC",
      title: `E2E maths ${uniqueTag()}`,
      userId: user.id,
    }),
    Promise.all(CHAPTERS.map((chapter) => createChapter({ ...chapter, written }))),
  ]);

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: null, name: "Everyday maths" }],
      skills: rows.map(({ skill }) => ({
        area: null,
        lessons: 1,
        name: skill.name,
        phase: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
    inputsKey: "path:e2e",
    phases: [{ name: "Everyday maths" }],
  });

  await Promise.all([
    ...rows.map(({ chapterId, lesson, skill }, position) =>
      planItemFixture({
        chapterId,
        kind: "lesson",
        lessonId: lesson.id,
        phase: 0,
        planId: plan.id,
        position,
        skillId: skill.id,
        titleSnapshot: lesson.title,
      }),
    ),
    planItemFixture({
      kind: "boss",
      phase: 0,
      planId: plan.id,
      position: rows.length,
      titleSnapshot: "Everyday maths",
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  const [first, second] = rows;

  if (!first || !second) {
    throw new Error("The path needs its first two lessons");
  }

  return { goal, lesson: first.lesson, secondLesson: second.lesson, user };
}

/** Today's one way on: a written lesson's is a link, so its page shows at once. */
export function findTodayStart(page: Page) {
  const name = /^(?:Start|Continue)\b/u;
  const main = page.getByRole("main");
  return main.getByRole("button", { name }).or(main.getByRole("link", { name }));
}
