import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { blueprintStructure } from "../library/exams/_test-utils/exam-structure";
import { courseGoalFixture, signedInCourseGoal } from "../view-models/_test-utils/course-goal";
import { getChapterView } from "../view-models/chapter/get-chapter-view";
import { getChapterMindMap } from "./get-chapter-mind-map";
import { listGoalMindMaps } from "./list-goal-mind-maps";
import { requestChapterMindMap } from "./request-chapter-mind-map";

async function writeLessons(lessonIds: string[]) {
  await db
    .update(tables.lessons)
    .set({ contentStatus: "completed" })
    .where(matching.lessons({ id: { in: [...lessonIds] } }));
}

function noticeSubject(name: string, topic: string, shortName?: string) {
  return {
    citation: { passage: "Conteúdo programático", sourceId: "notice" },
    name,
    questions: 10,
    shortName,
    topics: [topic],
    weight: null,
  };
}

function graphSkill(skill: { id: string; name: string }, area: string) {
  return { area, lessons: 1, name: skill.name, round: 0, skillId: skill.id };
}

/**
 * An exam whose plan schedules a later subject first, then a subject's second chapter before its
 * first: the syllabus numbers a subject's finished chapters first.
 */
async function examScheduledOutOfOrder() {
  const user = await userFixture();

  const [blueprint, spelling, law, cohesion] = await Promise.all([
    examBlueprintFixture({
      structure: blueprintStructure({
        subjects: [
          noticeSubject("Língua Portuguesa", "Ortografia", "Português"),
          noticeSubject("Direito Constitucional", "Princípios"),
        ],
      }),
    }),
    skillFixture({ name: "Aplicar a ortografia" }),
    skillFixture({ name: "Aplicar os princípios" }),
    skillFixture({ name: "Analisar a coesão" }),
  ]);

  const [goal, spellingChapter, lawChapter, cohesionChapter] = await Promise.all([
    goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId: user.id }),
    libraryChapterFixture({ title: "Grafia" }),
    libraryChapterFixture({ title: "A Constituição" }),
    libraryChapterFixture({ title: "Coesão" }),
  ]);

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: [
        graphSkill(spelling, "Língua Portuguesa"),
        graphSkill(law, "Direito Constitucional"),
        graphSkill(cohesion, "Língua Portuguesa"),
      ],
    },
  });

  const scheduled = [
    { chapter: lawChapter, skill: law, status: "todo" },
    { chapter: cohesionChapter, skill: cohesion, status: "todo" },
    { chapter: spellingChapter, skill: spelling, status: "done" },
  ] as const;

  await Promise.all(
    scheduled.map(async ({ chapter, skill, status }, position) => {
      const lesson = await libraryLessonFixture({ title: chapter.title });

      await Promise.all([
        chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
        planItemFixture({
          chapterId: chapter.id,
          planId: plan.id,
          position,
          skillId: skill.id,
          status,
        }),
      ]);
    }),
  );

  mockSession(user.id);
  return goal;
}

function firstLessons(fixture?: { lessons: { id: string }[] }) {
  return fixture?.lessons.slice(0, 2).map((lesson) => lesson.id) ?? [];
}

async function readyMindMaps(goalId: string) {
  const result = await listGoalMindMaps({ goalId });

  if (result.status !== "ready") {
    throw new Error(`Expected the goal's mind maps, got ${result.status}`);
  }

  return result.mindMaps;
}

describe("mind maps read from the saved plan", () => {
  it("lists every chapter of the plan that can have a map, finished or not, with its row's status", async () => {
    const user = await signInLearner();

    vi.stubGlobal("zoonkMapRunReader", async ({ runId }: { runId: string }) =>
      runId === "ended" ? null : runId,
    );

    const statuses = ["done", "testedOut", "todo", "todo"] as const;

    const [written, stale, making, owed, language, broken, setAside] = await Promise.all(
      Array.from({ length: 7 }, () =>
        courseGoalFixture({ statuses: [...statuses], userId: user.id }),
      ),
    );

    await Promise.all([
      db
        .update(tables.goals)
        .set({ kind: "language" })
        .where(eq(tables.goals.id, foundRow(language).goal.id)),
      writeLessons([...firstLessons(written), ...firstLessons(owed), ...firstLessons(language)]),
      db
        .update(tables.lessons)
        .set({ contentStatus: "failed", setAsideAt: new Date() })
        .where(matching.lessons({ id: { in: firstLessons(setAside) } })),
      db
        .update(tables.chapters)
        .set({ targetLanguage: "es" })
        .where(eq(tables.chapters.id, foundRow(setAside?.chapters[1]).id)),
      db
        .insert(tables.chapterMindMaps)
        .values({
          chapterId: stale?.chapters[0]?.id ?? "",
          language: "en",
          runId: "ended",
          status: "running",
        }),
      db
        .insert(tables.chapterMindMaps)
        .values({
          chapterId: making?.chapters[0]?.id ?? "",
          language: "en",
          runId: "making",
          status: "running",
        }),
      db
        .insert(tables.chapterMindMaps)
        .values({
          chapterId: broken?.chapters[0]?.id ?? "",
          language: "en",
          status: "completed",
          structure: { title: "Half a map" },
        }),
      db
        .insert(tables.followUps)
        .values({
          input: { chapterId: owed?.chapters[0]?.id, goalId: owed?.goal.id },
          key: owed?.chapters[0]?.id ?? "",
          kind: "makeChapterMindMap",
          userId: user.id,
        }),
    ]);

    const goals = [written, stale, making, owed, language, broken, setAside].flatMap((fixture) =>
      fixture ? [fixture.goal] : [],
    );

    const listed = await Promise.all(
      goals.map(async (goal) => {
        const mindMaps = await readyMindMaps(goal.id);
        return mindMaps.chapters.map(({ lessonsToWrite, status }) => [status, lessonsToWrite]);
      }),
    );

    const unwritten = ["available", 2];

    expect(listed).toStrictEqual([
      [["available", 0], unwritten],
      [unwritten, unwritten],
      [["writingLessons", 2], unwritten],
      [["drawing", 0], unwritten],
      [],
      [unwritten, unwritten],
      [],
    ]);
  });

  it("lists chapters as the syllabus numbers them, grouped under their subject pages' names", async () => {
    const goal = await examScheduledOutOfOrder();
    const mindMaps = await readyMindMaps(goal.id);

    expect(
      mindMaps.chapters.map(({ position, subject, title }) => [subject?.name, position, title]),
    ).toStrictEqual([
      ["Língua Portuguesa", 1, "Coesão"],
      ["Língua Portuguesa", 2, "Grafia"],
      ["Direito Constitucional", 1, "A Constituição"],
    ]);
  });

  it("lists a course plan's chapters as the course numbers them, as the chapter page does", async () => {
    const { chapters, goal, items } = await signedInCourseGoal();

    const moveItems = (toPosition: (index: number) => number) =>
      Promise.all(
        items.map((item, index) =>
          db
            .update(tables.planItems)
            .set({ position: toPosition(index) })
            .where(eq(tables.planItems.id, item.id))
            .returning()
            .then(foundRow),
        ),
      );

    await moveItems((index) => 100 + index);
    await moveItems((index) => (index + 2) % 4);

    const mindMaps = await readyMindMaps(goal.id);
    const listed = mindMaps.chapters.map(({ chapterId, position }) => [chapterId, position]);

    expect(listed).toStrictEqual(chapters.map((chapter, index) => [chapter.id, index + 1]));

    const pages = await Promise.all(
      chapters.map((chapter) => getChapterView({ chapterId: chapter.id })),
    );

    expect(
      pages.map((page, index) => [
        chapters[index]?.id,
        page.status === "ready" ? page.chapter.chapter.position : null,
      ]),
    ).toStrictEqual(listed);
  });

  it("keeps a chapter the plan files a lesson under only by the lesson's home", async () => {
    const { beginner, chapters, goal, plan } = await signedInCourseGoal({
      statuses: ["done", "done", "todo", "todo"],
    });

    const [lesson, skill] = await Promise.all([
      libraryLessonFixture({
        contentStatus: "completed",
        homeChapterId: beginner.id,
        title: "Waves",
      }),
      skillFixture({ name: "Wavelength" }),
    ]);

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
      chapterLessonFixture({ chapterId: beginner.id, lessonId: lesson.id, position: 0 }),
      planItemFixture({
        lessonId: lesson.id,
        planId: plan.id,
        position: 4,
        stageId: 1,
        status: "done",
        titleSnapshot: lesson.title,
      }),
    ]);

    await expect(getChapterMindMap({ chapterId: beginner.id })).resolves.toMatchObject({
      mindMap: { chapterId: beginner.id, status: "available", title: "Waves" },
      status: "ready",
    });

    const mindMaps = await readyMindMaps(goal.id);

    expect(mindMaps.chapters.map((chapter) => chapter.chapterId)).toStrictEqual([
      ...chapters.map((chapter) => chapter.id),
      beginner.id,
    ]);

    await expect(
      requestChapterMindMap({ chapterId: beginner.id, goalId: goal.id }),
    ).resolves.toStrictEqual({ generationId: null, status: "drawing" });
  });

  it.each(["the same skill", "a duplicate merged into it"])(
    "files no chapter under a lesson's home when an earlier chapter teaches %s first",
    async (taught) => {
      const { beginner, chapters, goal, lessons, plan, skills } = await signedInCourseGoal({
        statuses: ["done", "done", "todo", "todo"],
      });

      const [atom] = skills;

      const [lesson, duplicate] = await Promise.all([
        libraryLessonFixture({
          contentStatus: "completed",
          homeChapterId: beginner.id,
          title: "Atoms again",
        }),
        skillFixture({ mergedIntoId: atom?.id ?? null, name: "Atom (duplicate)" }),
      ]);

      await Promise.all([
        lessonSkillFixture({
          lessonId: lesson.id,
          skillId: (taught === "the same skill" ? atom?.id : duplicate.id) ?? "",
        }),
        chapterLessonFixture({ chapterId: beginner.id, lessonId: lesson.id, position: 0 }),
        planItemFixture({
          lessonId: lesson.id,
          planId: plan.id,
          position: 4,
          stageId: 1,
          status: "done",
          titleSnapshot: lesson.title,
        }),
        writeLessons(lessons.slice(0, 2).map((row) => row.id)),
        db.delete(tables.courseChapters).where(eq(tables.courseChapters.chapterId, beginner.id)),
      ]);

      await expect(getChapterMindMap({ chapterId: beginner.id })).resolves.toStrictEqual({
        status: "notFound",
      });

      await expect(
        requestChapterMindMap({ chapterId: beginner.id, goalId: goal.id }),
      ).resolves.toStrictEqual({ status: "notFound" });

      const mindMaps = await readyMindMaps(goal.id);

      expect(mindMaps.chapters.map((chapter) => chapter.chapterId)).toStrictEqual(
        chapters.map((chapter) => chapter.id),
      );
    },
  );
});
