import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { planItemFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import {
  learnerSkillFixture,
  mistakeFixture,
  playableMistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { changeChapterLessons } from "../../plans/change-chapter-lessons";
import { signedInCourseGoal } from "../_test-utils/course-goal";
import { getPathChapterView } from "../map/get-path-chapter-view";
import { getChapterView } from "./get-chapter-view";

function studied({ skillId, userId }: { skillId: string; userId: string }) {
  return learnerSkillFixture({
    lastReviewedAt: new Date(),
    reps: 1,
    skillId,
    stability: 3,
    state: "learning",
    userId,
  });
}

describe(getChapterView, () => {
  it("finds only chapters of the learner's own plan", async () => {
    const { chapters, goal } = await signedInCourseGoal();
    const chapterId = chapters[0]?.id ?? "";

    mockSession(null);

    await expect(getChapterView({ chapterId })).resolves.toStrictEqual({ status: "unauthorized" });

    await signInLearner();

    await expect(getChapterView({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(goal.userId);
    const outside = await libraryChapterFixture();

    await expect(getChapterView({ chapterId: outside.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getChapterView({ chapterId: "not-a-chapter" })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("lists the chapter's lessons with the next one to open, its map and its number", async () => {
    const { chapters, lessons, skills, user } = await signedInCourseGoal({
      statuses: ["done", "done", "done", "todo"],
    });

    await Promise.all([
      studied({ skillId: skills[2]?.id ?? "", userId: user.id }),
      db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(eq(tables.lessons.id, foundRow(lessons[2]).id)),
    ]);

    const result = await getChapterView({ chapterId: chapters[1]?.id ?? "" });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.chapter).toStrictEqual({
      chapterId: chapters[1]?.id,
      level: "overview",
      position: 2,
      state: "current",
      subject: null,
      title: "Inside the atom",
    });

    expect(
      view?.lessons.map((lesson) => [
        lesson.lessonId,
        lesson.state,
        lesson.minutes,
        lesson.written,
      ]),
    ).toStrictEqual([
      [lessons[2]?.id, "done", 7, true],
      [lessons[3]?.id, "next", 8, false],
    ]);

    expect(
      view?.skills.map((skill) => [skill.name, skill.state, skill.prerequisiteIds]),
    ).toStrictEqual([
      ["Orbital", "learning", [skills[1]?.id]],
      ["Energy levels", "new", [skills[2]?.id]],
    ]);

    expect(view?.lessons[1]?.skillIds).toStrictEqual([skills[3]?.id]);
    expect(view?.counts).toMatchObject({ learning: 1, new: 1, total: 2 });
  });

  it("lists the chapter's lessons the plan leaves out, done once the learner finished one", async () => {
    const { chapters, goal, lessons, user } = await signedInCourseGoal();
    const chapterId = chapters[0]?.id ?? "";

    const [left, finished] = await Promise.all([
      libraryLessonFixture({ title: "Spin" }),
      libraryLessonFixture({ title: "Tunneling" }),
    ]);

    await Promise.all([
      chapterLessonFixture({ chapterId, lessonId: left.id, position: 2 }),
      chapterLessonFixture({ chapterId, lessonId: finished.id, position: 3 }),
      learningEventFixture({ contentIds: { lessonId: finished.id }, userId: user.id }),
    ]);

    const result = await getChapterView({ chapterId });
    const view = result.status === "ready" ? result.chapter : null;

    expect(
      view?.lessons.map((lesson) => [lesson.lessonId, lesson.plan, lesson.state]),
    ).toStrictEqual([
      [lessons[0]?.id, "planned", "next"],
      [lessons[1]?.id, "planned", "upcoming"],
      [left.id, "notPlanned", "upcoming"],
      [finished.id, "notPlanned", "done"],
    ]);

    expect(view).toMatchObject({ lessonChange: { count: 2, kind: "add", placement: "chapter" } });

    const target = { chapterId, goalId: goal.id };

    await expect(getPathChapterView(target)).resolves.toMatchObject({
      chapter: { lessonChange: view?.lessonChange },
    });

    const input = { ...target, quote: view?.lessonChange?.quote ?? "" };
    await signInLearner();

    await expect(changeChapterLessons(input)).resolves.toMatchObject({ status: "notFound" });

    mockSession(user.id);
    const race = await Promise.all([changeChapterLessons(input), changeChapterLessons(input)]);

    expect(race.map((attempt) => attempt.status).toSorted()).toStrictEqual(["applied", "conflict"]);

    const updated = await getChapterView(target);
    const after = updated.status === "ready" ? updated.chapter : null;

    expect(after?.lessons.slice(2)).toMatchObject([
      { plan: "planned", state: "upcoming" },
      { plan: "planned", state: "done" },
    ]);

    expect(after?.lessonChange).toMatchObject({ count: 2, kind: "undo" });

    await expect(
      changeChapterLessons({ ...target, quote: after?.lessonChange?.quote ?? "" }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(getChapterView(target)).resolves.toMatchObject({
      chapter: { lessons: view?.lessons },
    });

    await expect(changeChapterLessons(input)).resolves.toMatchObject({ status: "conflict" });
  });

  it("points each chapter at the one the plan teaches after it, and the last at none", async () => {
    const { chapters } = await signedInCourseGoal();

    const views = await Promise.all(
      chapters.map((chapter) => getChapterView({ chapterId: chapter.id })),
    );

    expect(
      views.map((view) => (view.status === "ready" ? view.chapter.nextChapterId : "missing")),
    ).toStrictEqual([...chapters.slice(1).map((chapter) => chapter.id), null]);
  });

  it("finishes a chapter without its skipped lesson, and goes on past a skipped chapter", async () => {
    const { chapters } = await signedInCourseGoal({
      statuses: ["done", "skipped", "skipped", "skipped"],
    });

    const result = await getChapterView({ chapterId: chapters[0]?.id ?? "" });

    expect(result).toMatchObject({
      chapter: { chapter: { state: "done" }, nextChapterId: null },
      status: "ready",
    });
  });

  it("marks next the lesson today's session opens next, then the plan's next one", async () => {
    const { chapters, goal, items, lessons, user } = await signedInCourseGoal();
    const chapterId = chapters[0]?.id ?? "";

    const nextOf = async () => {
      const result = await getChapterView({ chapterId });
      const view = result.status === "ready" ? result.chapter : null;
      return view?.lessons.find((lesson) => lesson.state === "next")?.lessonId;
    };

    await db
      .update(tables.planItems)
      .set({ position: 10 })
      .where(eq(tables.planItems.id, foundRow(items[0]).id));

    await db
      .update(tables.planItems)
      .set({ position: 0 })
      .where(eq(tables.planItems.id, foundRow(items[1]).id));

    await expect(nextOf()).resolves.toBe(lessons[1]?.id);

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: getDateInTimeZone({ date: new Date(), timeZone: getAnswerTimeZone({ goal }) }),
      userId: user.id,
    });

    await Promise.all([
      studySessionBlockFixture({
        lessonId: lessons[1]?.id,
        position: 0,
        sessionId: session.id,
        status: "skipped",
      }),
      studySessionBlockFixture({
        lessonId: lessons[0]?.id,
        position: 1,
        sessionId: session.id,
        status: "active",
      }),
    ]);

    await expect(nextOf()).resolves.toBe(lessons[0]?.id);
  });

  it("opens a chapter whose skills were all met in an earlier chapter", async () => {
    const { plan, skills } = await signedInCourseGoal({
      statuses: ["done", "done", "todo", "todo"],
    });

    const atom = skills[0];

    const [chapter, lesson] = await Promise.all([
      libraryChapterFixture({ level: "overview", title: "Atoms again" }),
      libraryLessonFixture({ estimatedMinutes: 4, title: "Atoms in a solid" }),
    ]);

    await Promise.all([
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: atom?.id ?? "" }),
      planItemFixture({
        chapterId: chapter.id,
        lessonId: lesson.id,
        planId: plan.id,
        position: 4,
        stageId: 2,
        titleSnapshot: lesson.title,
      }),
    ]);

    const result = await getChapterView({ chapterId: chapter.id });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.chapter).toMatchObject({ position: 3, state: "upcoming", title: "Atoms again" });

    expect(view?.lessons.map((item) => [item.lessonId, item.state])).toStrictEqual([
      [lesson.id, "next"],
    ]);

    expect(view?.skills.map((skill) => skill.name)).toStrictEqual(["Atom"]);
  });

  it("counts a chapter item's lessons done once their skills are studied", async () => {
    const { chapters, items, lessons, plan, skills, user } = await signedInCourseGoal();

    await db
      .delete(tables.planItems)
      .where(matching.planItems({ id: { in: items.map((item) => item.id) } }));

    await planItemFixture({
      chapterId: chapters[0]?.id ?? null,
      kind: "chapter",
      planId: plan.id,
      position: 0,
      stageId: 1,
    });

    await studied({ skillId: skills[0]?.id ?? "", userId: user.id });

    const result = await getChapterView({ chapterId: chapters[0]?.id ?? "" });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.lessons.map((lesson) => [lesson.lessonId, lesson.state])).toStrictEqual([
      [lessons[0]?.id, "done"],
      [lessons[1]?.id, "next"],
    ]);
  });

  it("counts open mistakes on its skills and keeps finished lessons' summary cards", async () => {
    const { chapters, lessons, skills, user } = await signedInCourseGoal({
      statuses: ["done", "todo", "todo", "todo"],
    });

    await Promise.all([
      db
        .update(tables.lessons)
        .set({ summary: { ideas: [{ text: "Atoms are mostly empty." }] } })
        .where(eq(tables.lessons.id, foundRow(lessons[0]).id)),
      db
        .update(tables.lessons)
        .set({ summary: { ideas: [{ text: "Not finished yet." }] } })
        .where(eq(tables.lessons.id, foundRow(lessons[1]).id)),
      playableMistakeFixture({ skillId: skills[0]?.id, userId: user.id }),
      playableMistakeFixture({ skillId: skills[1]?.id, userId: user.id }),
      mistakeFixture({ skillId: skills[1]?.id, status: "fixed", userId: user.id }),
      playableMistakeFixture({ skillId: skills[2]?.id, userId: user.id }),
    ]);

    const result = await getChapterView({ chapterId: chapters[0]?.id ?? "" });
    const view = result.status === "ready" ? result.chapter : null;

    expect(view?.mistakes).toStrictEqual({ open: 2 });

    expect(view?.summaries).toStrictEqual([
      { ideas: ["Atoms are mostly empty."], lessonId: lessons[0]?.id, title: "Lesson about Atom" },
    ]);
  });

  it("counts no mistakes from a subject the learner took out of the plan", async () => {
    const { chapters, plan, skills, user } = await signedInCourseGoal({
      statuses: ["done", "done", "todo", "todo"],
    });

    await Promise.all([
      db
        .update(tables.plans)
        .set({
          graph: {
            skills: plannedSkills(
              skills.map((skill, index) => ({
                ...skill,
                area: index < 2 ? "Removed" : "Kept",
                round: Math.floor(index / 2),
              })),
            ),
          },
          settings: { skippedAreas: ["Removed"] },
        })
        .where(eq(tables.plans.id, plan.id)),
      playableMistakeFixture({ skillId: skills[0]?.id, userId: user.id }),
      playableMistakeFixture({ skillId: skills[2]?.id, userId: user.id }),
    ]);

    const [removed, kept] = await Promise.all(
      chapters.map((chapter) => getChapterView({ chapterId: chapter.id })),
    );

    expect(removed?.status === "ready" && removed.chapter.mistakes).toStrictEqual({ open: 0 });
    expect(kept?.status === "ready" && kept.chapter.mistakes).toStrictEqual({ open: 1 });
  });
});
