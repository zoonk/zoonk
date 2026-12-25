import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { awardLanguageLevelCertificates } from "../certificates/_utils/award-language-certificates";
import { startCourseWithPlan } from "../goals/_test-utils/start-course-with-plan";
import { getPlanLevelLabel, listPlanLevels } from "../language/levels/plan-levels";
import { listSkillExtensions } from "../library/curriculum/skill-extensions";
import { unplannedGoalFixture } from "./_test-utils/plan-library";
import { loadPlanScope } from "./_utils/plan-scope";
import { changeGoalPath } from "./change-goal-plan";
import { createGoalPath } from "./create-goal-plan";
import { DEFAULT_LESSON_MINUTES } from "./path/plan-units";
import { refreshGoalPath } from "./refresh-goal-path";

async function addChapter({
  courseId,
  lessons,
  position,
  skillIds,
  title,
}: {
  courseId: string;
  lessons: number;
  position: number;
  skillIds: string[];
  title: string;
}) {
  const chapter = await libraryChapterFixture({ language: "pt", targetLanguage: "en", title });

  const created = await Promise.all(
    Array.from({ length: lessons }, (_, index) =>
      libraryLessonFixture({
        estimatedMinutes: DEFAULT_LESSON_MINUTES,
        homeChapterId: chapter.id,
        language: "pt",
        targetLanguage: "en",
        title: `${title} ${index + 1}`,
      }),
    ),
  );

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId, level: "beginner", position }),
    ...skillIds.map((skillId) =>
      db
        .insert(tables.chapterSkills)
        .values({ chapterId: chapter.id, skillId })
        .returning()
        .then(foundRow),
    ),
    ...created.map((lesson, index) =>
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: index }),
    ),
  ]);

  return chapter;
}

function beginnerSkill() {
  return skillFixture({ cefrLevel: "A1", language: "pt", level: "beginner", targetLanguage: "en" });
}

async function aimedGoal({
  courseId,
  skills,
}: {
  courseId: string;
  skills: { id: string; lessons: number; name: string }[];
}) {
  const user = await userFixture();

  const { goal, plan } = await unplannedGoalFixture({
    details: { level: "none", targetScore: "A2" },
    kind: "language",
    language: "pt",
    primaryCourseId: courseId,
    settings: { startDate: "2020-09-28", stopsAtAim: true },
    targetLanguage: "en",
    userId: user.id,
  });

  mockSession(user.id);

  await createGoalPath({
    goalId: goal.id,
    graph: {
      skills: skills.map((skill) => ({
        area: "English",
        courseIds: [courseId],
        lessons: skill.lessons,
        name: skill.name,
        round: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
  });

  return { goal, plan };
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
      sizes: [12, 12],
    },
    {
      chapters: [
        { lessons: 14, teaches: [0] },
        ...Array.from({ length: 4 }, () => ({ lessons: 4, teaches: [0, 1] })),
      ],
      sizes: [10, 12],
    },
  ])(
    "studies chapters two situations share without waiting on lessons nobody will write (sizes $sizes)",
    async ({ chapters, sizes }) => {
      const course = await courseFixture({ language: "pt", targetLanguage: "en" });
      const situations = await Promise.all(sizes.map(() => beginnerSkill()));

      for (const [position, chapter] of chapters.entries()) {
        // oxlint-disable-next-line no-await-in-loop -- Chapters keep their course order.
        await addChapter({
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

      const { goal, plan } = await aimedGoal({ courseId: course.id, skills });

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

  it("earns a level once every lesson the plan holds for it is studied", async () => {
    const course = await courseFixture({
      format: "language",
      language: "pt",
      targetLanguage: "en",
    });

    const skill = await beginnerSkill();

    for (const position of [0, 1, 2]) {
      // oxlint-disable-next-line no-await-in-loop -- Chapters keep their course order.
      await addChapter({
        courseId: course.id,
        lessons: 8,
        position,
        skillIds: [skill.id],
        title: `Unit ${position}`,
      });
    }

    const { goal, plan } = await aimedGoal({
      courseId: course.id,
      skills: [{ id: skill.id, lessons: 10, name: skill.name }],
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

    expect(levels[0]).toMatchObject({ size: 10, studied: 10 });
    expect(getPlanLevelLabel(levels)).toBe("A1+");

    await expect(
      db.$count(tables.certificates, matching.certificates({ goalId: goal.id, level: "A1" })),
    ).resolves.toBe(1);
  });

  it("counts a lesson the learner finished after its chapter drops it", async () => {
    const course = await courseFixture({ language: "pt", targetLanguage: "en" });
    const skill = await beginnerSkill();

    const [first] = await Promise.all([
      addChapter({
        courseId: course.id,
        lessons: 4,
        position: 0,
        skillIds: [skill.id],
        title: "A",
      }),
      addChapter({
        courseId: course.id,
        lessons: 2,
        position: 1,
        skillIds: [skill.id],
        title: "B",
      }),
    ]);

    const { goal, plan } = await aimedGoal({
      courseId: course.id,
      skills: [{ id: skill.id, lessons: 12, name: skill.name }],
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
    expect(planned).toBe(12);
  });

  it("counts a lesson the learner finished after skipping the basics drops it", async () => {
    const course = await courseFixture({
      format: "language",
      language: "pt",
      targetLanguage: "en",
    });

    const skill = await beginnerSkill();

    const [basics, next] = await Promise.all([
      addChapter({
        courseId: course.id,
        lessons: 4,
        position: 0,
        skillIds: [skill.id],
        title: "A",
      }),
      addChapter({
        courseId: course.id,
        lessons: 4,
        position: 1,
        skillIds: [skill.id],
        title: "B",
      }),
    ]);

    await db
      .update(tables.courseChapters)
      .set({ level: "intermediate" })
      .where(eq(tables.courseChapters.chapterId, next.id));

    const { goal, plan } = await aimedGoal({
      courseId: course.id,
      skills: [{ id: skill.id, lessons: 12, name: skill.name }],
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
        operations: [{ areas: ["English"], kind: "setAreaStart", start: "pastBasics" }],
        timeZone: "UTC",
      },
    });

    const items = await db.query.planItems.findMany({ where: { kind: "lesson", planId: plan.id } });
    const planned = items.reduce((sum, item) => sum + (item.lessonId ? 1 : (item.lessons ?? 0)), 0);

    expect(items.filter((item) => item.status === "done")).toHaveLength(1);
    expect(planned).toBe(12);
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

    const chapter = await addChapter({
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
