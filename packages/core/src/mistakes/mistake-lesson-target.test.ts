import { db, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { mistakeListInputSchema } from "./contract";
import { getMistakePractice } from "./get-mistake-practice";
import { listCurrentUserMistakes } from "./list-current-user-mistakes";

async function targets({ written }: { written: boolean }) {
  const [user, other, skill] = await Promise.all([userFixture(), userFixture(), skillFixture()]);

  const [outline, generating, ready, familiar] = await Promise.all([
    libraryLessonFixture(),
    libraryLessonFixture({ contentStatus: "running" }),
    libraryLessonFixture({ contentStatus: written ? "completed" : "pending" }),
    libraryLessonFixture({ contentStatus: written ? "completed" : "pending" }),
  ]);

  await db
    .insert(tables.lessonSkills)
    .values(
      [outline, generating, ready, familiar].map((lesson, index) => ({
        createdAt: new Date(Date.UTC(2026, 8, index + 1)),
        lessonId: lesson.id,
        skillId: skill.id,
      })),
    );

  await Promise.all([
    learningEventFixture({ contentIds: { lessonId: outline.id }, userId: other.id }),
    db
      .insert(tables.learningEvents)
      .values({
        contentIds: { lessonId: outline.id },
        hour: 12,
        kind: "lesson",
        localDate: new Date("2026-09-01"),
        startedAt: new Date("2026-09-01T12:00:00Z"),
        userId: user.id,
        weekday: 2,
      }),
  ]);

  mockSession(user.id);
  return { familiar, generating, outline, ready, skill, user };
}

async function notebookLesson(mistakeId: string) {
  const result = await listCurrentUserMistakes(mistakeListInputSchema.parse({}));

  expect(result.status).toBe("ready");

  return result.status === "ready"
    ? result.mistakes.find((mistake) => mistake.id === mistakeId)?.lesson
    : undefined;
}

describe("The mistakes notebook's lesson target", () => {
  it("prefers a completed teaching lesson over a written one, without changing drills", async () => {
    const { familiar, outline, skill, user } = await targets({ written: true });
    const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

    await learningEventFixture({
      contentIds: { lessonId: familiar.id },
      kind: "review",
      userId: user.id,
    });

    const mistake = await mistakeFixture({
      cause: "gap",
      createdAt: new Date("2026-09-01"),
      itemId: item.id,
      skillId: skill.id,
      userId: user.id,
    });

    await expect(notebookLesson(mistake.id)).resolves.toStrictEqual({
      id: familiar.id,
      title: familiar.title,
    });

    const drill = await getMistakePractice({ timeZone: "UTC" });

    expect(drill.status === "ready" && drill.practice[0]?.drill.lesson?.id).toBe(outline.id);
  });

  it("otherwise prefers the first written teaching lesson over an outline or running draft", async () => {
    const { ready, skill, user } = await targets({ written: true });
    const mistake = await mistakeFixture({ skillId: skill.id, userId: user.id });

    await expect(notebookLesson(mistake.id)).resolves.toStrictEqual({
      id: ready.id,
      title: ready.title,
    });
  });

  it("keeps the lesson where the mistake was made even when another teaching lesson is completed", async () => {
    const { familiar, outline, skill, user } = await targets({ written: true });
    const step = await libraryStepFixture({ lessonId: outline.id, skillId: skill.id });

    await learningEventFixture({ contentIds: { lessonId: familiar.id }, userId: user.id });
    const mistake = await mistakeFixture({ skillId: skill.id, stepId: step.id, userId: user.id });

    await expect(notebookLesson(mistake.id)).resolves.toStrictEqual({
      id: outline.id,
      title: outline.title,
    });
  });

  it("never picks another learner's private lesson even if it is written and was completed", async () => {
    const { familiar, outline, ready, skill, user } = await targets({ written: true });
    const owner = await userFixture();

    await db
      .update(tables.lessons)
      .set({ ownerId: owner.id, visibility: "private" })
      .where(matching.lessons({ id: { in: [ready.id, familiar.id] } }));

    await learningEventFixture({ contentIds: { lessonId: familiar.id }, userId: user.id });
    const mistake = await mistakeFixture({ skillId: skill.id, userId: user.id });

    await expect(notebookLesson(mistake.id)).resolves.toStrictEqual({
      id: outline.id,
      title: outline.title,
    });
  });

  it("keeps an exam's lesson on a language for people whose plan has it", async () => {
    const [user, skill, course] = await Promise.all([
      userFixture(),
      skillFixture(),
      courseFixture({ format: "core", targetLanguage: "es" }),
    ]);

    const chapter = await libraryChapterFixture({ homeCourseId: course.id, targetLanguage: "es" });

    const [exam, own] = await Promise.all([
      libraryLessonFixture({ homeChapterId: chapter.id, targetLanguage: "es" }),
      libraryLessonFixture({ targetLanguage: "es" }),
    ]);

    await db
      .insert(tables.lessonSkills)
      .values(
        [exam, own].map((lesson, index) => ({
          createdAt: new Date(Date.UTC(2026, 8, index + 1)),
          lessonId: lesson.id,
          skillId: skill.id,
        })),
      );

    const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

    const mistake = await mistakeFixture({
      cause: "gap",
      createdAt: new Date("2026-09-01"),
      itemId: item.id,
      skillId: skill.id,
      userId: user.id,
    });

    mockSession(user.id);

    const read = async () => {
      const practice = await getMistakePractice({ timeZone: "UTC" });
      const drill = practice.status === "ready" ? practice.practice[0]?.drill.lesson?.id : null;
      const notebook = await notebookLesson(mistake.id);
      return { drill, notebook: notebook?.id };
    };

    await expect(read()).resolves.toStrictEqual({ drill: own.id, notebook: own.id });

    const goal = await goalFixture({ kind: "exam", userId: user.id });

    await db.insert(tables.plans).values({ goalId: goal.id }).onConflictDoNothing();
    const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));

    await db
      .insert(tables.planItems)
      .values({
        kind: "lesson",
        lessonId: exam.id,
        planId: plan.id,
        position: 0,
        titleSnapshot: exam.title,
      });

    await expect(read()).resolves.toMatchObject({ drill: exam.id });
  });
});
