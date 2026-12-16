import { prisma } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import {
  chapterSkillFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { findOpenSet, pick, setGoalFixture } from "../sets/_test-utils/set-goal";
import { ensureOpenSetFor } from "../sets/ensure-open-set-for";
import { getLanguageUnitView } from "../view-models/language/get-language-unit-view";
import { getPathChapterView } from "../view-models/map/get-path-chapter-view";
import { changeChapterLessons } from "./change-chapter-lessons";
import { changeGoalPath } from "./change-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

describe(changeChapterLessons, () => {
  it("keeps the chosen lessons through a plan edit and takes only those out of Today on undo", async () => {
    const { chapters, goal, plan, lessons } = await setGoalFixture({
      chapters: [
        { lessons: 1, title: "Shares" },
        { lessons: 1, title: "Bonds" },
      ],
    });

    const chapterId = pick(chapters, 0).chapter.id;
    const target = { chapterId, goalId: goal.id };
    const extra = await libraryLessonFixture({ title: "Dividends" });

    await Promise.all([
      chapterLessonFixture({ chapterId, lessonId: pick(lessons, 1).id, position: 1 }),
      chapterLessonFixture({ chapterId, lessonId: extra.id, position: 2 }),
    ]);

    const before = await getPathChapterView(target);
    const change = before.status === "ready" ? before.chapter.lessonChange : null;

    expect(change).toMatchObject({ count: 1, kind: "add" });

    await changeChapterLessons({ ...target, quote: change?.quote ?? "" });

    const saved = () =>
      prisma.planItem.findMany({
        orderBy: { position: "asc" },
        where: { kind: "lesson", planId: plan.id },
      });

    const added = await saved();

    expect(added.map((item) => item.lessonId)).toStrictEqual([
      pick(lessons, 0).id,
      extra.id,
      pick(lessons, 1).id,
    ]);

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ amount: "more", kind: "setPractice", until: null }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    await ensureOpenSetFor({ goalId: goal.id, userId: goal.userId });

    async function stops() {
      const open = await findOpenSet(goal.id);
      return open?.stops.map((stop) => stop.lessonId);
    }

    await expect(stops()).resolves.toContain(extra.id);

    const after = await getPathChapterView(target);
    const undo = after.status === "ready" ? after.chapter.lessonChange : null;

    expect(undo).toMatchObject({ count: 1, kind: "undo" });

    await changeChapterLessons({ ...target, quote: undo?.quote ?? "" });

    await expect(stops()).resolves.not.toContain(extra.id);

    const removed = await saved();

    expect(removed.map((item) => item.lessonId)).toStrictEqual(lessons.map((row) => row.id));

    await expect(prisma.plan.findUnique({ where: { id: plan.id } })).resolves.toMatchObject({
      settings: { practiceBias: "morePractice" },
    });
  });

  it("requires a fresh decision when a unit gains a lesson and never enrolls later lessons", async () => {
    const { arriving, goal, user } = await languageGoalFixture();
    mockSession(user.id);
    const target = { chapterId: arriving.id, goalId: goal.id };

    async function addLesson(position: number) {
      const lesson = await libraryLessonFixture({ language: "pt", targetLanguage: "en" });
      await chapterLessonFixture({ chapterId: arriving.id, lessonId: lesson.id, position });
    }

    async function read() {
      const result = await getLanguageUnitView(target);
      return result.status === "ready" ? result.unit : null;
    }

    await addLesson(2);
    const before = await read();
    await addLesson(3);

    await expect(
      changeChapterLessons({ ...target, quote: before?.lessonChange?.quote ?? "" }),
    ).resolves.toMatchObject({ status: "conflict" });

    const fresh = await read();

    expect(fresh?.lessonChange).toMatchObject({ count: 2, kind: "add" });

    await expect(
      changeChapterLessons({ ...target, quote: fresh?.lessonChange?.quote ?? "" }),
    ).resolves.toMatchObject({ status: "applied" });

    await addLesson(4);
    const after = await read();

    expect(after?.lessons.map((lesson) => lesson.plan)).toStrictEqual([
      "planned",
      "planned",
      "planned",
      "planned",
      "notPlanned",
    ]);
  });

  it("puts a wholly omitted matching unit after the last planned lesson and undoes just that unit", async () => {
    const { goal, plan, user } = await languageGoalFixture();
    mockSession(user.id);
    const language = { language: "pt", targetLanguage: "en" };
    const unit = await libraryChapterFixture(language);
    const lesson = await libraryLessonFixture({ ...language, homeChapterId: unit.id });
    const target = { chapterId: unit.id, goalId: goal.id };
    await chapterLessonFixture({ chapterId: unit.id, lessonId: lesson.id, position: 0 });

    const before = await getLanguageUnitView(target);
    const change = before.status === "ready" ? before.unit.lessonChange : null;

    expect(change).toMatchObject({ count: 1, kind: "add", placement: "plan" });

    await changeChapterLessons({ ...target, quote: change?.quote ?? "" });

    await expect(
      prisma.planItem.findFirst({
        orderBy: { position: "desc" },
        where: { kind: "lesson", planId: plan.id },
      }),
    ).resolves.toMatchObject({ lessonId: lesson.id });

    const saved = await getLanguageUnitView(target);
    const undo = saved.status === "ready" ? saved.unit.lessonChange : null;

    expect(undo).toMatchObject({ kind: "undo" });

    await changeChapterLessons({ ...target, quote: undo?.quote ?? "" });

    await expect(
      prisma.planItem.count({ where: { lessonId: lesson.id, planId: plan.id } }),
    ).resolves.toBe(0);
  });

  it("keeps Undo when the course refresh also finds the chosen lesson and keeps it out after undo", async () => {
    const { chapters, goal, plan, skills } = await setGoalFixture({
      chapters: [{ lessons: 1, title: "Shares" }],
    });

    const chapterId = pick(chapters, 0).chapter.id;

    const extra = await libraryLessonFixture({
      homeChapterId: chapterId,
      title: "Reading a dividend yield",
    });

    await chapterLessonFixture({ chapterId, lessonId: extra.id, position: 1 });
    await chapterSkillFixture({ chapterId, skillId: pick(skills, 0).id });
    const target = { chapterId, goalId: goal.id };

    async function change() {
      const view = await getPathChapterView(target);
      return view.status === "ready" ? view.chapter.lessonChange : null;
    }

    const add = await change();

    expect(add).toMatchObject({ count: 1, kind: "add" });

    await changeChapterLessons({ ...target, quote: add?.quote ?? "" });
    await refreshGoalPath({ goalId: goal.id });
    const undo = await change();

    expect(undo).toMatchObject({ count: 1, kind: "undo" });

    await changeChapterLessons({ ...target, quote: undo?.quote ?? "" });
    await refreshGoalPath({ goalId: goal.id });

    await expect(
      prisma.planItem.count({ where: { lessonId: extra.id, planId: plan.id } }),
    ).resolves.toBe(0);

    await expect(change()).resolves.toMatchObject({ count: 1, kind: "add" });
  });
});
