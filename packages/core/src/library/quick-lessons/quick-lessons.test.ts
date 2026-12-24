import { countRows, found, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  chapterSkillFixture,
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
import { assert, describe, expect, it } from "vitest";
import { loadSkillLessons } from "../../plans/_utils/planner-lessons";
import { LIBRARY_BANK } from "../items/question-bank";
import {
  QUICK_LESSON_MINUTES,
  getQuickLessonIdentityKey,
  isQuickLessonIdentityKey,
} from "./quick-lesson-identity";
import { ensureQuickLessons, findQuickLessons } from "./quick-lessons";

async function taughtSkill() {
  const course = await courseFixture({ language: "pt", title: "Biologia" });

  const [chapter, skill] = await Promise.all([
    libraryChapterFixture({
      homeCourseId: course.id,
      language: "pt",
      level: "intermediate",
      title: "Biomoléculas",
    }),
    skillFixture({
      description: "A ordem dos aminoácidos define a forma da proteína e o que ela faz.",
      language: "pt",
      level: "intermediate",
      name: "Relacionar estrutura proteica e função",
    }),
  ]);

  const lesson = await libraryLessonFixture({
    homeChapterId: chapter.id,
    language: "pt",
    level: "intermediate",
    title: "Proteínas e enzimas",
  });

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level: "intermediate" }),
    chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
  ]);

  return { chapter, lesson, skill };
}

describe(ensureQuickLessons, () => {
  it("writes one shared quick lesson per skill, outside every chapter, and the same one every time", async () => {
    const { chapter, skill } = await taughtSkill();

    const [first, again] = await Promise.all([
      ensureQuickLessons({ skillIds: [skill.id] }),
      ensureQuickLessons({ skillIds: [skill.id] }),
    ]);

    const quick = first.get(skill.id);

    expect(quick).toStrictEqual({
      estimatedMinutes: QUICK_LESSON_MINUTES,
      lessonId: expect.any(String),
      title: "Aula rápida: Relacionar estrutura proteica e função",
    });

    expect(again.get(skill.id)).toStrictEqual(quick);

    assert(quick);

    const lesson = await prisma.orm.public.Lesson.where({ id: quick.lessonId })
      .include("chapters")
      .include("skills")
      .firstOrThrow();

    expect(lesson).toMatchObject({
      canDo: "Relacionar estrutura proteica e função",
      contentStatus: "pending",
      description: "A ordem dos aminoácidos define a forma da proteína e o que ela faz.",
      homeChapterId: chapter.id,
      language: "pt",
      level: "intermediate",
      ownerId: null,
      specStatus: "pending",
      visibility: "public",
    });

    expect(isQuickLessonIdentityKey(lesson.identityKey)).toBe(true);
    expect(lesson.skills.map((entry) => entry.skillId)).toStrictEqual([skill.id]);
    expect(lesson.chapters).toStrictEqual([]);

    const other = await skillFixture({ language: "pt", name: "Explicar a ação de uma enzima" });
    const both = await ensureQuickLessons({ skillIds: [skill.id, other.id] });

    expect(both.get(skill.id)).toStrictEqual(quick);
    expect(both.get(other.id)?.lessonId).not.toBe(quick?.lessonId);
  });

  it("keeps a private skill's quick lesson private to its owner", async () => {
    const owner = await userFixture();

    const skill = await skillFixture({
      language: "pt",
      name: "Montar a tabela das organelas",
      ownerId: owner.id,
      visibility: "private",
    });

    const quickLessons = await ensureQuickLessons({ skillIds: [skill.id] });
    const quick = quickLessons.get(skill.id);
    assert(quick);

    await expect(
      prisma.orm.public.Lesson.where({ id: quick.lessonId }).firstOrThrow(),
    ).resolves.toMatchObject({ homeChapterId: null, ownerId: owner.id, visibility: "private" });
  });

  it("is never planned as one of its skill's lessons", async () => {
    const [{ lesson, skill }, user] = await Promise.all([taughtSkill(), userFixture()]);
    await ensureQuickLessons({ skillIds: [skill.id] });

    const lessons = await loadSkillLessons({
      bank: LIBRARY_BANK,
      goal: { examBlueprintId: null, kind: "exam", language: "en" },
      skillIds: [skill.id],
      userId: user.id,
    });

    expect(lessons.map((entry) => entry.lessonId)).toStrictEqual([lesson.id]);
  });
});

describe(findQuickLessons, () => {
  it("reads the quick lessons that exist without creating any, leaving out one set aside", async () => {
    const [{ skill }, other, setAside] = await Promise.all([
      taughtSkill(),
      skillFixture({ language: "pt" }),
      skillFixture({ language: "pt" }),
    ]);

    await expect(findQuickLessons({ skillIds: [skill.id] })).resolves.toStrictEqual(new Map());

    const made = await ensureQuickLessons({ skillIds: [skill.id, setAside.id] });

    const left = made.get(setAside.id);
    assert(left);

    await found(
      prisma.orm.public.Lesson.where({ id: left.lessonId }).updateAll({ setAsideAt: new Date() }),
    );

    const existing = await findQuickLessons({ skillIds: [skill.id, other.id, setAside.id] });

    expect(existing).toStrictEqual(new Map([[skill.id, made.get(skill.id)]]));
    await expect(ensureQuickLessons({ skillIds: [setAside.id] })).resolves.toStrictEqual(new Map());

    await expect(
      countRows(
        prisma.orm.public.Lesson.where({
          identityKey: getQuickLessonIdentityKey({ ownerId: null, skillId: other.id }),
        }),
      ),
    ).resolves.toBe(0);
  });
});
