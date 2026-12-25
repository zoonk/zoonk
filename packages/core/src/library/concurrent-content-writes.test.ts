import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { CGU } from "../exams/mocks/_test-utils/cgu-written";
import { storeLessonSpecs } from "./curriculum/save-lesson-specs";
import { tagTeachingChapters } from "./curriculum/teaching-chapters";
import { examStructureSchema } from "./exams/blueprint-contract";
import { recordTopicFrequency } from "./exams/record-topic-frequency";
import { retireUnaskedQuestions } from "./lessons/lesson-versions";
import { temperatureSpec } from "./quality/_test-utils/written-lessons";
import { retireRewrittenItems } from "./review-flags/flagged-items";
import { addSkillsPrerequisites } from "./skills/create-skill";

describe("content written by several runs at once", () => {
  it("keeps every lesson split from its chapter's lessons, each after its own", async () => {
    const chapter = await libraryChapterFixture();
    const workflowRunId = randomUUID();

    const pairs = await Promise.all(
      Array.from({ length: 4 }, async (_, position) => {
        const [lesson, split] = await Promise.all([
          libraryLessonFixture({
            homeChapterId: chapter.id,
            specRunId: workflowRunId,
            specStatus: "running",
          }),
          libraryLessonFixture({ homeChapterId: chapter.id }),
        ]);

        await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position });
        return [lesson.id, split.id] as const;
      }),
    );

    await Promise.all(
      pairs.map(([lessonId, splitId]) =>
        storeLessonSpecs({
          first: temperatureSpec(),
          homeChapterId: chapter.id,
          lessonId,
          splitIds: [splitId],
          workflowRunId,
        }),
      ),
    );

    const placed = await db.query.chapterLessons.findMany({
      orderBy: { position: "asc" },
      where: { chapterId: chapter.id },
    });

    expect(placed.map(({ lessonId }) => lessonId)).toStrictEqual(pairs.flat());
  });

  it("keeps what each run found about an exam's subjects", async () => {
    const blueprint = await examBlueprintFixture({ structure: CGU });
    const names = ["Law", "Economics", "Statistics", "Accounting"];

    await Promise.all(
      names.map((name) =>
        recordTopicFrequency({
          examBlueprintId: blueprint.id,
          subjects: [
            {
              basis: "Past papers",
              name,
              source: { title: null, url: "https://example.test/papers" },
              topics: [],
            },
          ],
        }),
      ),
    );

    const { structure } = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    expect(
      examStructureSchema
        .parse(structure)
        .pastTopicFrequency?.subjects.map(({ name }) => name)
        .toSorted(),
    ).toStrictEqual(names.toSorted());
  });

  it("saves the same tags and prerequisites sent in opposite orders", async () => {
    const [course, chapter, skills] = await Promise.all([
      courseFixture(),
      libraryChapterFixture(),
      Promise.all(Array.from({ length: 40 }, () => skillFixture())),
    ]);

    const skillIds = skills.map(({ id }) => id);
    const orders = [skillIds, skillIds.toReversed(), skillIds, skillIds.toReversed()];
    const taught = new Set(skillIds.slice(0, 10));

    await Promise.all(
      orders.flatMap((order) => [
        tagTeachingChapters({
          courseId: course.id,
          tags: [{ chapterId: chapter.id, skillIds: order }],
        }),
        addSkillsPrerequisites(
          new Map(
            order
              .filter((id) => taught.has(id))
              .map((id) => [id, order.filter((other) => !taught.has(other))]),
          ),
        ),
      ]),
    );

    await expect(
      db.$count(tables.chapterSkills, eq(tables.chapterSkills.chapterId, chapter.id)),
    ).resolves.toBe(40);

    await expect(
      db.$count(
        tables.skillPrerequisites,
        matching.skillPrerequisites({ skillId: { in: [...taught] } }),
      ),
    ).resolves.toBe(300);
  });

  it("retires the same questions from two kinds of writer", async () => {
    const skill = await skillFixture();

    const items = await Promise.all(
      Array.from({ length: 40 }, () => itemFixture({ skillId: skill.id })),
    );

    const itemIds = items.map(({ id }) => id);

    await Promise.all(
      Array.from({ length: 3 }).flatMap(() => [
        retireRewrittenItems({ itemIds: itemIds.toReversed(), preparedAt: new Date() }),
        db.transaction((tx) => retireUnaskedQuestions(tx, { itemIds })),
      ]),
    );

    await expect(
      db.$count(
        tables.items,
        matching.items({ id: { in: [...itemIds] }, retiredAt: { isNull: true } }),
      ),
    ).resolves.toBe(0);
  });
});
