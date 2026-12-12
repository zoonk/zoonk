import { prisma } from "@zoonk/db";
import { dataTableFixture, lessonDataTableFixture } from "@zoonk/testing/fixtures/data-tables";
import { libraryStepFixture, stepVariantFixture } from "@zoonk/testing/fixtures/library-steps";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { loadLessonDataTables } from "../../library/data-tables/load-data-tables";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { regionLiteracyChart } from "../../library/quality/_test-utils/data-tables";
import { drawWrittenVisual } from "../../library/quality/_utils/drawn-visuals";
import { createSourceChangeNotice } from "../../library/sources/content-review-flags";
import {
  approve,
  proposeFix,
  publishedLesson,
  signInApprover,
  signInProposer,
} from "./_test-utils/content-fix-steps";

const text = "Regional literacy rates vary.";

async function chartLesson() {
  const [{ check, lesson, reading }, tableA, tableB, page] = await Promise.all([
    publishedLesson(),
    dataTableFixture(),
    dataTableFixture(),
    sourceFixture(),
  ]);

  await Promise.all([
    lessonDataTableFixture({ dataTableId: tableA.id, lessonId: lesson.id }),
    lessonDataTableFixture({ dataTableId: tableB.id, lessonId: lesson.id }),
  ]);

  const tables = await loadLessonDataTables(lesson.id);

  const draw = (table: string) =>
    drawWrittenVisual({ tables, visual: regionLiteracyChart({ table }) }).visual;

  const chart = await libraryStepFixture({
    content: { text, visual: draw(tableA.id) },
    lessonId: lesson.id,
    position: 2,
  });

  await prisma.stepSource.createMany({
    data: [
      { contentHash: tableA.sourceHash, sourceId: tableA.sourceId ?? "", stepId: chart.id },
      { contentHash: page.contentHash, sourceId: page.id, stepId: chart.id },
    ],
  });

  return { chart, check, draw, lesson, page, reading, tableA, tableB };
}

type ChartLesson = Awaited<ReturnType<typeof chartLesson>>;

async function publish(changes: object[]) {
  await signInProposer();
  const fix = await proposeFix({ changes, reason: "Draw the chart from the newer table" });
  const { key } = await signInApprover();

  await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
    fix: { status: "applied" },
  });
}

async function chartReads(lessonId: string) {
  const chart = await prisma.step.findFirstOrThrow({
    select: { sources: { select: { contentHash: true, sourceId: true } } },
    where: { ...CURRENT_STEPS, kind: "explanation", lessonId, position: 2 },
  });

  return chart.sources.toSorted((a, b) => a.sourceId.localeCompare(b.sourceId));
}

function noticeFor(sourceId: string) {
  return prisma.$transaction((tx) =>
    createSourceChangeNotice({
      data: {
        contentHash: "after-the-update",
        examBlueprintId: null,
        fields: ["observations"],
        generatedAt: new Date(),
        language: "pt",
        message: "The table published new figures.",
        model: "test/model",
        previousHash: "before-the-update",
        promptVersion: "v1",
        runId: "r1",
        sourceId,
      },
      tx,
    }),
  );
}

const paths: [string, (lesson: ChartLesson, content: object) => object[]][] = [
  [
    "a lesson screens fix",
    ({ chart, check, lesson, reading }, content) => [
      {
        id: lesson.id,
        model: "Lesson",
        setScreens: {
          screens: [{ id: reading.id }, { id: check.id }, { content, id: chart.id }],
          version: 1,
        },
      },
    ],
  ],
  ["a screen fix", ({ chart }, content) => [{ id: chart.id, model: "Step", set: { content } }]],
];

describe("a staff fix that draws a kept chart from another table", () => {
  it.each(paths)("reads the new table's source after %s", async (_path, changes) => {
    const lesson = await chartLesson();
    const { draw, page, tableA, tableB } = lesson;

    await publish(changes(lesson, { text, visual: draw(tableB.id) }));

    await expect(chartReads(lesson.lesson.id)).resolves.toStrictEqual(
      [
        { contentHash: tableB.sourceHash, sourceId: tableB.sourceId },
        { contentHash: page.contentHash, sourceId: page.id },
      ].toSorted((a, b) => (a.sourceId ?? "").localeCompare(b.sourceId ?? "")),
    );

    await noticeFor(tableA.sourceId ?? "");

    await expect(
      prisma.contentReviewFlag.count({ where: { lessonId: lesson.lesson.id } }),
    ).resolves.toBe(0);

    await noticeFor(tableB.sourceId ?? "");

    await expect(
      prisma.contentReviewFlag.count({ where: { lessonId: lesson.lesson.id } }),
    ).resolves.toBe(1);
  });

  it("reads the table a screen version's chart draws from, beside the screen's own", async () => {
    const lesson = await chartLesson();
    const { chart, draw, page, tableA, tableB } = lesson;

    const variant = await stepVariantFixture({
      content: { text, visual: draw(tableA.id) },
      stepId: chart.id,
    });

    await publish([
      { id: variant.id, model: "StepVariant", set: { content: { text, visual: draw(tableB.id) } } },
    ]);

    await expect(chartReads(lesson.lesson.id)).resolves.toStrictEqual(
      [
        { contentHash: tableA.sourceHash, sourceId: tableA.sourceId },
        { contentHash: tableB.sourceHash, sourceId: tableB.sourceId },
        { contentHash: page.contentHash, sourceId: page.id },
      ].toSorted((a, b) => (a.sourceId ?? "").localeCompare(b.sourceId ?? "")),
    );
  });
});
