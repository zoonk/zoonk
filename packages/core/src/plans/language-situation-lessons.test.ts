import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { awardLanguageLevelCertificates } from "../certificates/_utils/award-language-certificates";
import { listPathLessons } from "../goals/_test-utils/instrument-goal";
import { startCourseWithPlan } from "../goals/_test-utils/start-course-with-plan";
import { getPlanLevelLabel, listPlanLevels } from "../language/levels/plan-levels";
import { addEnglishChapter } from "../library/curriculum/_test-utils/english-chapter";
import { listSkillExtensions } from "../library/curriculum/skill-extensions";
import { getSceneKey } from "../library/language/scene-lesson-identity";
import { languagePlanFixture } from "./_test-utils/language-plan";
import { loadPlanScope } from "./_utils/plan-scope";
import { changeGoalPath } from "./change-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

function beginnerSkill() {
  return skillFixture({ cefrLevel: "A1", language: "pt", level: "beginner", targetLanguage: "en" });
}

describe("a language situation's lessons, up to its size", () => {
  it.each([
    {
      chapters: [
        { lessons: 6, teaches: [0, 1] },
        { lessons: 6, teaches: [0, 1] },
        { lessons: 6, teaches: [0] },
        { lessons: 6, teaches: [1] },
      ],
      sizes: [8, 8],
    },
    {
      chapters: [
        { lessons: 10, teaches: [0] },
        ...Array.from({ length: 4 }, () => ({ lessons: 4, teaches: [0, 1] })),
      ],
      sizes: [6, 8],
    },
  ])(
    "studies chapters two situations share without waiting on lessons nobody will write (sizes $sizes)",
    async ({ chapters, sizes }) => {
      const course = await courseFixture({ language: "pt", targetLanguage: "en" });
      const situations = await Promise.all(sizes.map(() => beginnerSkill()));

      for (const [position, chapter] of chapters.entries()) {
        // oxlint-disable-next-line no-await-in-loop -- Chapters keep their course order.
        await addEnglishChapter({
          courseId: course.id,
          lessons: chapter.lessons,
          position,
          skillIds: chapter.teaches.map((index) => situations[index]?.id ?? ""),
          title: `Unit ${position}`,
        });
      }

      const skills = situations.map((skill, index) => ({
        id: skill.id,
        lessons: sizes[index] ?? 0,
        name: skill.name,
      }));

      const { goal, plan } = await languagePlanFixture({ courseId: course.id, situations: skills });

      const [items, extensions] = await Promise.all([
        db.query.planItems.findMany({ where: { kind: "lesson", planId: plan.id } }),
        listSkillExtensions({ goalId: goal.id, skillIds: skills.map((skill) => skill.id) }),
      ]);

      expect(items.filter((item) => item.lessonId)).toHaveLength(
        sizes.reduce((sum, size) => sum + size, 0),
      );

      expect(items.filter((item) => !item.lessonId)).toStrictEqual([]);
      expect(extensions).toStrictEqual([]);
    },
  );

  it("teaches every lesson a scene plays when only the scene is about the plan's situation", async () => {
    const course = await courseFixture({ language: "pt", targetLanguage: "en" });
    const [planned, other] = await Promise.all([beginnerSkill(), beginnerSkill()]);

    const chapter = await addEnglishChapter({
      courseId: course.id,
      lessons: 5,
      position: 0,
      skillIds: [other.id],
      title: "Book by phone",
    });

    const lessons = await db.query.chapterLessons.findMany({
      orderBy: { position: "asc" },
      where: { chapterId: chapter.id },
    });

    const sceneId = lessons.at(-1)?.lessonId ?? "";

    await Promise.all([
      lessonSkillFixture({ lessonId: sceneId, skillId: planned.id }),
      db
        .update(tables.lessons)
        .set({ identityKey: getSceneKey(chapter.id) })
        .where(eq(tables.lessons.id, sceneId)),
    ]);

    const { goal } = await languagePlanFixture({
      courseId: course.id,
      situations: [{ id: planned.id, lessons: 1, name: planned.name }],
    });

    const items = await listPathLessons(goal.id);

    expect(items.flatMap((item) => item.lessonId ?? [])).toStrictEqual(
      lessons.map((row) => row.lessonId),
    );
  });

  it("earns a level once every lesson the plan holds for it is studied", async () => {
    const course = await courseFixture({
      format: "language",
      language: "pt",
      targetLanguage: "en",
    });

    const skill = await beginnerSkill();

    for (const position of [0, 1, 2]) {
      // oxlint-disable-next-line no-await-in-loop -- Chapters keep their course order.
      await addEnglishChapter({
        courseId: course.id,
        lessons: 8,
        position,
        skillIds: [skill.id],
        title: `Unit ${position}`,
      });
    }

    const { goal, plan } = await languagePlanFixture({
      courseId: course.id,
      situations: [{ id: skill.id, lessons: 7, name: skill.name }],
    });

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(eq(tables.planItems.planId, plan.id));

    const saved = foundRow(
      await db.query.plans.findFirst({ where: { id: plan.id }, with: { items: true } }),
    );

    const scope = await loadPlanScope(db, { goal, plan: saved });

    const levels = listPlanLevels({
      items: saved.items,
      scope,
      skills: new Map([[skill.id, skill]]),
    });

    await db.transaction((tx) => awardLanguageLevelCertificates(tx, { finished: saved.items }));

    expect(levels[0]).toMatchObject({ size: 7, studied: 7 });
    expect(getPlanLevelLabel(levels)).toBe("A1+");

    await expect(
      db.$count(tables.certificates, matching.certificates({ goalId: goal.id, level: "A1" })),
    ).resolves.toBe(1);
  });

  it("counts a lesson the learner finished after its chapter drops it", async () => {
    const course = await courseFixture({ language: "pt", targetLanguage: "en" });
    const skill = await beginnerSkill();

    const [first] = await Promise.all([
      addEnglishChapter({
        courseId: course.id,
        lessons: 3,
        position: 0,
        skillIds: [skill.id],
        title: "A",
      }),
      addEnglishChapter({
        courseId: course.id,
        lessons: 1,
        position: 1,
        skillIds: [skill.id],
        title: "B",
      }),
    ]);

    const { goal, plan } = await languagePlanFixture({
      courseId: course.id,
      situations: [{ id: skill.id, lessons: 8, name: skill.name }],
    });

    const finished = await db.query.planItems.findMany({
      limit: 2,
      orderBy: { position: "asc" },
      where: { chapterId: first.id, planId: plan.id },
    });

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(matching.planItems({ id: { in: finished.map((item) => item.id) } }));

    await db
      .delete(tables.chapterLessons)
      .where(
        matching.chapterLessons({ chapterId: first.id, lessonId: finished[0]?.lessonId ?? "" }),
      );

    await refreshGoalPath({ goalId: goal.id });

    const items = await db.query.planItems.findMany({ where: { kind: "lesson", planId: plan.id } });

    const planned = items.reduce((sum, item) => sum + (item.lessonId ? 1 : (item.lessons ?? 0)), 0);

    expect(items.filter((item) => item.status === "done")).toHaveLength(2);
    expect(planned).toBe(8);
  });

  it("counts a lesson the learner finished after skipping the basics drops it", async () => {
    const course = await courseFixture({
      format: "language",
      language: "pt",
      targetLanguage: "en",
    });

    const skill = await beginnerSkill();

    const [basics, next] = await Promise.all([
      addEnglishChapter({
        courseId: course.id,
        lessons: 4,
        position: 0,
        skillIds: [skill.id],
        title: "A",
      }),
      addEnglishChapter({
        courseId: course.id,
        lessons: 3,
        position: 1,
        skillIds: [skill.id],
        title: "B",
      }),
    ]);

    await db
      .update(tables.courseChapters)
      .set({ level: "intermediate" })
      .where(eq(tables.courseChapters.chapterId, next.id));

    const { goal, plan } = await languagePlanFixture({
      courseId: course.id,
      situations: [{ id: skill.id, lessons: 8, name: skill.name }],
    });

    const first = foundRow(
      await db.query.planItems.findFirst({
        where: { chapterId: basics.id, kind: "lesson", planId: plan.id },
      }),
    );

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(eq(tables.planItems.id, first.id));

    await changeGoalPath({
      goalId: goal.id,
      input: {
        operations: [{ areas: ["Curso"], kind: "setAreaStart", start: "pastBasics" }],
        timeZone: "UTC",
      },
    });

    const items = await db.query.planItems.findMany({ where: { kind: "lesson", planId: plan.id } });
    const planned = items.reduce((sum, item) => sum + (item.lessonId ? 1 : (item.lessons ?? 0)), 0);

    expect(items.filter((item) => item.status === "done")).toHaveLength(1);
    expect(planned).toBe(8);
  });

  it("keeps a whole course chapter a learner starts from", async () => {
    const user = await userFixture();

    const course = await courseFixture({
      format: "language",
      isPublished: true,
      language: "pt",
      targetLanguage: "en",
      visibility: "public",
    });

    const skill = await beginnerSkill();

    const chapter = await addEnglishChapter({
      courseId: course.id,
      lessons: 10,
      position: 0,
      skillIds: [skill.id],
      title: "Unit",
    });

    const last = foundRow(
      await db.query.chapterLessons.findFirst({
        orderBy: { position: "desc" },
        where: { chapterId: chapter.id },
      }),
    );

    await lessonSkillFixture({ lessonId: last.lessonId, skillId: skill.id });
    mockSession(user.id);

    const result = await startCourseWithPlan({
      courseId: course.id,
      input: { chapterId: chapter.id },
    });

    if (result.status !== "created") {
      throw new Error(`The course didn't start: ${result.status}`);
    }

    const items = await db.query.planItems.findMany({
      where: { kind: "lesson", plan: { goalId: result.goal.id } },
    });

    expect(items).toHaveLength(10);
  });
});
