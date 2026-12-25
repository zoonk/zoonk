import { db, eq, foundRow, tables } from "@zoonk/db";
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
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

describe(createGoalPath, () => {
  it("credits lessons in a mixed exam chapter to the subjects they teach", async () => {
    const [user, course, chapter, math, language, science, geography] = await Promise.all([
      userFixture(),
      courseFixture({ title: "ENEM" }),
      libraryChapterFixture({ title: "Painéis visuais e representações de ondas" }),
      skillFixture({ name: "Ler gráficos e tabelas" }),
      skillFixture({ name: "Interpretar textos multimodais em contexto" }),
      skillFixture({ name: "Analisar a propagação de ondas" }),
      skillFixture({ name: "Interpretar mapas temáticos e projeções" }),
    ]);

    const topics = [
      { area: "Matemática", skill: math },
      { area: "Linguagens", skill: language },
      { area: "Ciências da Natureza", skill: science },
      { area: "Ciências Humanas", skill: geography },
    ];

    const rows = [
      { name: "Interpretar anúncios multimodais", title: "Ênfase visual em anúncios" },
      { name: "Interpretar mapas temáticos", title: "Mapas temáticos e legendas" },
      { name: "Comparar gráficos em painéis", title: "Gráficos combinados em painéis" },
      {
        name: "Determinar período em gráficos de ondas",
        title: "Período e frequência em gráficos",
      },
      { name: null, title: "Tabelas de frequência" },
      { name: "Interpretar oscilações em cordas", title: "Ondas em um fio" },
    ];

    const [{ goal, plan }] = await Promise.all([
      unplannedGoalFixture({ kind: "exam", language: "pt", title: "ENEM 2027", userId: user.id }),
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
      ...[math, language, science].map((skill) =>
        chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
      ),
      ...rows.map(async ({ title, name }, position) => {
        const [lesson, skill] = await Promise.all([
          libraryLessonFixture({ homeChapterId: chapter.id, title }),
          name ? skillFixture({ name }) : science,
        ]);

        await Promise.all([
          chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
          lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        ]);
      }),
    ]);

    mockSession(user.id);

    await createGoalPath({
      goalId: goal.id,
      graph: {
        skills: topics.map(({ area, skill }) => ({
          area,
          courseIds: [course.id],
          lessons: 1,
          name: skill.name,
          round: 0,
          skillId: skill.id,
          weight: null,
        })),
      },
    });

    const items = await db.query.planItems.findMany({ where: { kind: "lesson", planId: plan.id } });
    const bySkill = new Map(topics.map(({ area, skill }) => [skill.id, area]));

    expect(
      Object.fromEntries(
        items.map((item) => [item.titleSnapshot, bySkill.get(item.skillId ?? "")]),
      ),
    ).toStrictEqual({
      "Gráficos combinados em painéis": "Matemática",
      "Mapas temáticos e legendas": "Ciências Humanas",
      "Ondas em um fio": "Ciências da Natureza",
      "Período e frequência em gráficos": "Ciências da Natureza",
      "Tabelas de frequência": "Ciências da Natureza",
      "Ênfase visual em anúncios": "Linguagens",
    });

    const previous = foundRow(
      await db
        .update(tables.planItems)
        .set({ completedAt: new Date(), skillId: math.id, status: "done" })
        .where(
          eq(
            tables.planItems.id,
            foundRow(items.find((item) => item.titleSnapshot === "Ênfase visual em anúncios")).id,
          ),
        )
        .returning(),
    );

    await refreshGoalPath({ goalId: goal.id });

    await expect(
      db.query.planItems.findFirst({ where: { id: previous.id } }),
    ).resolves.toMatchObject({ skillId: math.id, status: "done" });
  });
});
