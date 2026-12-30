import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { itemFixture, skillsFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { pickBank } from "./question-bank";

describe("question-bank", () => {
  it("draws one choice and two tasks per skill, replacing only the missing kind after a report or retry", async () => {
    const org = await aiOrganizationFixture();
    const course = await courseFixture({ isPublished: true, organizationId: org.id });
    const chapter = await libraryChapterFixture();
    await courseChapterFixture({ chapterId: chapter.id, courseId: course.id });
    const skills = await skillsFixture(Array.from({ length: 8 }, (_, index) => `Skill ${index}`));

    await Promise.all(
      skills.map((skill) => chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id })),
    );

    const target = { courseId: course.id, courseLevel: "beginner", kind: "course" } as const;
    const input = { language: "en", moreTime: false, target };
    const { request } = foundRow(await pickBank(db, input, []));

    expect(request.batches.map(({ count, choices }) => [count, choices])).toStrictEqual(
      Array.from({ length: 8 }, () => [6, 2]),
    );

    const rows = await Promise.all(
      skills.flatMap(({ id: skillId }) => {
        const props = { field: request.scope, heldFor: "test" as const, skillId };

        return [
          itemFixture(props),
          itemFixture(props),
          ...Array.from({ length: 4 }, () =>
            itemFixture({
              ...props,
              content: {
                question: "Order from earliest to latest.",
                reason: "The times increase.",
                steps: ["5 am", "7 am", "9 am", "11 am"],
              },
              format: "order",
            }),
          ),
        ];
      }),
    );

    const choices = new Set(
      rows.filter((row) => row.format === "multipleChoice").map((row) => row.id),
    );

    const first = foundRow(await pickBank(db, input, []));
    const second = foundRow(await pickBank(db, input, [first]));

    for (const sitting of [first, second]) {
      expect(sitting.request.batches).toStrictEqual([]);

      for (const { id } of skills) {
        const group = sitting.questions.filter((question) => question.skillId === id);

        expect(group).toHaveLength(3);
        expect(group.filter((question) => choices.has(question.id))).toHaveLength(1);
      }
    }

    expect(
      new Set([...first.questions, ...second.questions].map((question) => question.id)).size,
    ).toBe(48);

    const third = foundRow(await pickBank(db, input, [first, second]));

    expect(
      third.request.batches.map(({ count, choices: amount }) => [count, amount]),
    ).toStrictEqual(Array.from({ length: 8 }, () => [3, 1]));

    const reported = foundRow(rows.find((row) => !choices.has(row.id)));

    await db
      .update(tables.items)
      .set({ retiredAt: new Date() })
      .where(eq(tables.items.id, reported.id));

    const replacement = foundRow(await pickBank(db, input, []));

    expect(replacement.request.batches).toMatchObject([
      { choices: 0, count: 1, skillId: reported.skillId },
    ]);
  });
});
