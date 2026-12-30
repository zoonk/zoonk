import { db, matching, tables } from "@zoonk/db";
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
import { listItems, pathGoalFixture, pick } from "../stops/_test-utils/path-goal";
import { readNext, startedStop } from "../stops/_test-utils/play-stop";
import { getLanguageUnitView } from "../view-models/language/get-language-unit-view";
import { getPathChapterView } from "../view-models/map/get-path-chapter-view";
import { changeChapterLessons } from "./change-chapter-lessons";
import { changeGoalPath } from "./change-goal-plan";
import { isPathLesson } from "./path/path-stages";
import { listCoveredLessons } from "./path/stages";
import { refreshGoalPath } from "./refresh-goal-path";

describe(changeChapterLessons, () => {
  it("keeps the chosen lessons through a plan edit and takes only those out of Learn on undo", async () => {
    const { chapters, goal, plan, lessons } = await pathGoalFixture({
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
      db.query.planItems.findMany({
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
        input: { operations: [{ kind: "setReview", off: true, until: null }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    async function stops() {
      const { block } = await readNext(goal.id);
      return block.stops.map((stop) => stop.key);
    }

    await expect(stops()).resolves.toContain(`lesson:${extra.id}`);

    const after = await getPathChapterView(target);
    const undo = after.status === "ready" ? after.chapter.lessonChange : null;

    expect(undo).toMatchObject({ count: 1, kind: "undo" });

    await changeChapterLessons({ ...target, quote: undo?.quote ?? "" });

    await expect(stops()).resolves.not.toContain(`lesson:${extra.id}`);

    const removed = await saved();

    expect(removed.map((item) => item.lessonId)).toStrictEqual(lessons.map((row) => row.id));

    await expect(db.query.plans.findFirst({ where: { id: plan.id } })).resolves.toMatchObject({
      settings: { review: { off: true } },
    });
  });

  it("cuts lessons added to a started stage's chapters into short stages after it", async () => {
    const { chapters, goal, items, plan } = await pathGoalFixture({
      chapters: ["Shares", "Bonds", "Dividends"].map((title) => ({ lessons: 3, title })),
    });

    await startedStop({ goalId: goal.id, stopKey: `lesson:${pick(items, 0).lessonId}` });

    for (const { chapter } of chapters) {
      const target = { chapterId: chapter.id, goalId: goal.id };

      // oxlint-disable-next-line no-await-in-loop -- Each chapter is changed after the one before.
      await Promise.all(
        Array.from({ length: 7 }, async (_, index) => {
          const extra = await libraryLessonFixture({ title: `${chapter.title} ${index + 4}` });

          await chapterLessonFixture({
            chapterId: chapter.id,
            lessonId: extra.id,
            position: index + 3,
          });
        }),
      );

      // oxlint-disable-next-line no-await-in-loop -- Each chapter is changed after the one before.
      const view = await getPathChapterView(target);
      const change = view.status === "ready" ? view.chapter.lessonChange : null;

      // oxlint-disable-next-line no-await-in-loop -- Each chapter is changed after the one before.
      await expect(
        changeChapterLessons({ ...target, quote: change?.quote ?? "" }),
      ).resolves.toMatchObject({ status: "applied" });
    }

    const rows = await listItems(plan.id);
    const lessons = rows.filter((row) => isPathLesson(row));
    const fights = listCoveredLessons(rows);
    const sizes = fights.map((fight) => fight.lessons.length);

    expect(lessons).toHaveLength(30);
    expect(sizes[0]).toBe(9);
    expect(sizes.reduce((total, size) => total + size, 0)).toBe(30);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(14);
    expect(rows.filter((row) => row.kind === "boss")).toHaveLength(fights.length);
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
      db.query.planItems.findFirst({
        orderBy: { position: "desc" },
        where: { kind: "lesson", planId: plan.id },
      }),
    ).resolves.toMatchObject({ lessonId: lesson.id });

    const saved = await getLanguageUnitView(target);
    const undo = saved.status === "ready" ? saved.unit.lessonChange : null;

    expect(undo).toMatchObject({ kind: "undo" });

    await changeChapterLessons({ ...target, quote: undo?.quote ?? "" });

    await expect(
      db.$count(tables.planItems, matching.planItems({ lessonId: lesson.id, planId: plan.id })),
    ).resolves.toBe(0);
  });

  it("keeps Undo when the course refresh also finds the chosen lesson and keeps it out after undo", async () => {
    const { chapters, goal, plan, skills } = await pathGoalFixture({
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
      db.$count(tables.planItems, matching.planItems({ lessonId: extra.id, planId: plan.id })),
    ).resolves.toBe(0);

    await expect(change()).resolves.toMatchObject({ count: 1, kind: "add" });
  });
});
