import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { safeAsync } from "@zoonk/utils/error";
import { describe, expect, it } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../../_test-utils/learner-lock";
import { mockSession } from "../../_test-utils/mock-session";
import { getReadingLessonKey } from "../../library/language/reading/reading-lesson-identity";
import { languagePlanFixture } from "../../plans/_test-utils/language-plan";
import { loadPlanAtToken } from "../../plans/_utils/plan-token";
import { applyPathEdit } from "../../plans/path/edit-path";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { getLanguageUnitsView } from "../../view-models/language/get-language-units-view";
import { setReadingScript } from "../reading-script/set-reading-script";
import { skipReadingLessons } from "./skip-reading-lessons";

const TIME_ZONE = "UTC";

function readSerbianIn(readingScript: "Cyrl" | "Latn") {
  return setReadingScript({ input: { readingScript }, language: "sr" });
}

async function japaneseGoal() {
  const setup = await languageGoalFixture();

  const goal = foundRow(
    await db
      .update(tables.goals)
      .set({ targetLanguage: "ja", timezone: TIME_ZONE })
      .where(eq(tables.goals.id, setup.goal.id))
      .returning(),
  );

  mockSession(setup.user.id);
  return { ...setup, goal };
}

/** Shared by every course of the pair, so tests running at once get one. */
async function readingLesson({
  number,
  targetLanguage,
}: {
  number: number;
  targetLanguage: string;
}) {
  const identityKey = getReadingLessonKey({ number, targetLanguage });
  const saved = () => db.query.lessons.findFirst({ where: { identityKey, language: "pt" } });

  const { data } = await safeAsync(() =>
    libraryLessonFixture({
      estimatedMinutes: 3,
      identityKey,
      language: "pt",
      targetLanguage,
      title: `Leitura ${number}`,
    }),
  );

  return data ?? foundRow(await saved());
}

const CHAPTERS = [0, 1, 2];

/** Three chapters of three lessons, each closed by its reading lesson, in a new learner's plan. */
async function readingGoal(targetLanguage: string) {
  const course = await courseFixture({ format: "language", language: "pt", targetLanguage });

  const skills = await Promise.all(
    CHAPTERS.map((index) =>
      skillFixture({
        language: "pt",
        level: "beginner",
        name: `Situação ${index} ${course.id}`,
        targetLanguage,
      }),
    ),
  );

  const readings = await Promise.all(
    CHAPTERS.map((index) => readingLesson({ number: index + 1, targetLanguage })),
  );

  await Promise.all(
    CHAPTERS.map(async (index) => {
      const chapter = await libraryChapterFixture({
        language: "pt",
        targetLanguage,
        title: `Capítulo ${index}`,
      });

      const lessons = await Promise.all(
        CHAPTERS.map((part) =>
          libraryLessonFixture({
            homeChapterId: chapter.id,
            language: "pt",
            targetLanguage,
            title: `${index}.${part}`,
          }),
        ),
      );

      await Promise.all([
        courseChapterFixture({
          chapterId: chapter.id,
          courseId: course.id,
          level: "beginner",
          position: index,
        }),
        db
          .insert(tables.chapterSkills)
          .values({ chapterId: chapter.id, skillId: skills[index]?.id ?? "" }),
        ...[...lessons, readings[index]].map((lesson, position) =>
          chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson?.id ?? "", position }),
        ),
      ]);
    }),
  );

  const { goal, plan, user } = await languagePlanFixture({
    courseId: course.id,
    situations: skills.map(({ id, name }) => ({ id, lessons: 3, name })),
    targetLanguage,
  });

  return { goal, plan, readings, skills, user };
}

async function readPath(planId: string): Promise<string[]> {
  const items = await db.query.planItems.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId, status: { ne: "skipped" } },
  });

  return items.map((item) => item.titleSnapshot);
}

async function finishThrough({ planId, title }: { planId: string; title: string }) {
  const items = await db.query.planItems.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId },
  });

  const done = items.slice(0, items.findIndex((item) => item.titleSnapshot === title) + 1);

  await db
    .update(tables.planItems)
    .set({ completedAt: new Date(), status: "done" })
    .where(matching.planItems({ id: { in: done.map((item) => item.id) } }));
}

async function readingLink(goalId: string) {
  const result = await getLanguageUnitsView({ goalId });
  return result.status === "ready" ? result.units.alphabet : undefined;
}

const SPOKEN = CHAPTERS.map((index) => CHAPTERS.map((part) => `${index}.${part}`));
const [FIRST = [], SECOND = [], THIRD = []] = SPOKEN;

describe("reading lessons", () => {
  it("end each chapter on top of its size, and leave the plan once the learner says they read the script", async () => {
    const { goal, plan, readings } = await readingGoal("ja");

    await expect(readPath(plan.id)).resolves.toStrictEqual([
      ...FIRST,
      "Leitura 1",
      ...SECOND,
      "Leitura 2",
      ...THIRD,
      "Leitura 3",
    ]);

    await expect(readingLink(goal.id)).resolves.toMatchObject({
      lessonId: readings[0]?.id,
      pending: true,
    });

    await finishThrough({ planId: plan.id, title: "Leitura 1" });

    await expect(readingLink(goal.id)).resolves.toMatchObject({
      lessonId: readings[1]?.id,
      pending: true,
    });

    await skipReadingLessons(goal.id);

    await expect(readPath(plan.id)).resolves.toStrictEqual([
      ...FIRST,
      "Leitura 1",
      ...SECOND,
      ...THIRD,
    ]);

    await expect(readingLink(goal.id)).resolves.toMatchObject({
      lessonId: readings[0]?.id,
      pending: false,
    });
  });

  it("stay in order when the learner moves or leaves out the chapters they end", async () => {
    const { goal, plan, skills } = await readingGoal("ko");

    const [, second, third] = skills.map((skill) => skill.id);

    const edit = await applyPathEdit({
      context: foundRow(await loadPlanAtToken(goal.id, {})),
      operations: [
        {
          kind: "moveChapters",
          moves: [
            { skillIds: [third ?? ""], title: "Capítulo 2", to: "next" },
            { skillIds: [second ?? ""], title: "Capítulo 1", to: "out" },
          ],
        },
      ],
    });

    expect(edit).toMatchObject({
      change: { effect: { chapters: { next: ["Capítulo 2"], out: ["Capítulo 1"] } } },
      status: "applied",
    });

    await expect(readPath(plan.id)).resolves.toStrictEqual([
      ...THIRD,
      ...FIRST,
      "Leitura 1",
      "Leitura 2",
      "Leitura 3",
    ]);
  });

  it("leave the plan when a level test shows the learner reads the script, never for right answers in lessons", async () => {
    const { goal, plan, user } = await readingGoal("ru");

    await db
      .insert(tables.languageSkillLevels)
      .values({ language: "ru", score: 1, skill: "reading", startScore: 0, userId: user.id });

    await refreshGoalPath({ goalId: goal.id });

    await expect(readPath(plan.id)).resolves.toContain("Leitura 1");

    await db
      .update(tables.goals)
      .set({ details: { ...(goal.details as object), skillLevels: { reading: "A2" } } })
      .where(eq(tables.goals.id, goal.id));

    await refreshGoalPath({ goalId: goal.id });

    await expect(readPath(plan.id)).resolves.toStrictEqual(SPOKEN.flat());
  });

  it("follow the script a learner of Serbian reads", async () => {
    const { goal, plan } = await readingGoal("sr");

    await expect(readPath(plan.id)).resolves.toStrictEqual(SPOKEN.flat());
    await expect(readingLink(goal.id)).resolves.toBeNull();
    await expect(skipReadingLessons(goal.id)).resolves.toStrictEqual({ status: "notLanguage" });

    await readSerbianIn("Cyrl");

    await expect(readPath(plan.id)).resolves.toContain("Leitura 1");
    await expect(readingLink(goal.id)).resolves.toMatchObject({ pending: true });

    await readSerbianIn("Latn");

    await expect(readPath(plan.id)).resolves.toStrictEqual(SPOKEN.flat());
  });

  it("are skipped only in the learner's own goals in a script that's new to them", async () => {
    const [{ goal }, english, other] = await Promise.all([
      japaneseGoal(),
      languageGoalFixture(),
      userFixture(),
    ]);

    const topic = await goalFixture({ userId: english.user.id });

    mockSession(null);

    await expect(skipReadingLessons(goal.id)).resolves.toStrictEqual({ status: "unauthorized" });

    mockSession(other.id);

    await expect(skipReadingLessons(goal.id)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(english.user.id);

    await expect(skipReadingLessons(english.goal.id)).resolves.toStrictEqual({
      status: "notLanguage",
    });

    await expect(skipReadingLessons(topic.id)).resolves.toStrictEqual({ status: "notLanguage" });
  });
});

/** The skip marks the plan once, and saving the path without its reading lessons once more. */
const SKIP_AND_ITS_PATH = 2;

describe("alphabet skip admission", () => {
  it("marks selection once, preserves current details, and serializes a duplicate skip", async () => {
    const { goal, user, plan } = await japaneseGoal();

    const holder = holdLearnerLock({
      beforeCommit: (tx) =>
        tx
          .update(tables.goals)
          .set({ details: { ...(goal.details as object), concurrent: "kept" } })
          .where(eq(tables.goals.id, goal.id))
          .returning()
          .then(foundRow),
      userId: user.id,
    });

    const pid = await holder.pid;
    const skips = Promise.all([skipReadingLessons(goal.id), skipReadingLessons(goal.id)]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
      await waitForBlockedStatement(pid, /SELECT plan.id FROM plans/u);
    } finally {
      holder.release();
      await Promise.all([holder.done, skips]);
    }

    await expect(skips).resolves.toStrictEqual([{ status: "skipped" }, { status: "skipped" }]);

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: plan.inputVersion + SKIP_AND_ITS_PATH });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({
      details: { alphabetIntro: "skipped", concurrent: "kept", targetLevel: "B1+" },
    });

    await skipReadingLessons(goal.id);
  });

  it("rolls back admission if the goal becomes ineligible while it waits", async () => {
    const { goal, user, plan } = await japaneseGoal();

    const holder = holdLearnerLock({
      beforeCommit: async (tx) =>
        tx
          .update(tables.goals)
          .set({ targetLanguage: "en" })
          .where(eq(tables.goals.id, goal.id))
          .returning()
          .then(foundRow),
      userId: user.id,
    });

    const pid = await holder.pid;
    const skip = skipReadingLessons(goal.id);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      holder.release();
      await Promise.all([holder.done, skip]);
    }

    await expect(skip).resolves.toStrictEqual({ status: "notLanguage" });

    const after = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(after.inputVersion).toBe(plan.inputVersion);
  });
});
