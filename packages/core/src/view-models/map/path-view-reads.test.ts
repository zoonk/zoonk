import { prisma } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { session as sessionBoundary } from "../../_test-utils/test-boundaries";
import { getPathGoalPreparation } from "../../preparation/get-goal-preparation";
import { seedPathPersonaCopy } from "../../seed/seed";
import { pick, setGoalFixture } from "../../sets/_test-utils/set-goal";
import { getPathProgressView } from "../progress/get-progress-view";
import { getPathSyllabusView } from "../syllabus/get-syllabus-view";
import { getFieldPathMapView } from "./get-field-map-view";
import { getPathChapterView } from "./get-path-chapter-view";
import { pathChapterViewSchema } from "./path-chapter-contract";

describe("ordered goal views", () => {
  it("reads the path views of a dated goal without writing or returning a schedule", async () => {
    const { goalId, userId } = await seedPathPersonaCopy({
      copyKey: "dated-path-views",
      email: "dated-path-views@zoonk.test",
      persona: "stocks",
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });
    const saved = await prisma.plan.findUniqueOrThrow({ where: { goalId } });

    const reads = await countDatabaseStatements(() =>
      Promise.all([
        getFieldPathMapView({ goalId }),
        getPathSyllabusView({ goalId }),
        getPathProgressView({ goalId }),
        getPathGoalPreparation(goalId),
      ]),
    );

    expect(reads.writes).toBe(0);

    const [map, syllabus, progress, prep] = reads.result;

    expect(reads.result.map((view) => view.status)).toStrictEqual([
      "ready",
      "ready",
      "ready",
      "ready",
    ]);

    await expect(prisma.plan.findUnique({ where: { goalId } })).resolves.toMatchObject({
      inputsKey: saved.inputsKey,
      version: saved.version,
    });

    expect(map).toMatchObject({
      map: {
        phases: expect.arrayContaining([
          {
            counts: expect.anything(),
            index: expect.any(Number),
            name: expect.any(String),
            state: "current",
          },
        ]),
      },
    });

    const viewed = JSON.stringify([syllabus, progress, prep]);

    expect(viewed).not.toMatch(/"(?:nextDate|weekGain|estimatedMinutes|targetDate|leftOut)":/u);
    expect(prep.status === "ready" && prep.preparation).not.toHaveProperty("status");
  });

  it("opens a chapter on the ordered path without using the dated day", async () => {
    const { chapters, goal, items, lessons } = await setGoalFixture({
      chapters: [
        { lessons: 6, title: "How shares work" },
        { lessons: 3, phase: 1, title: "Picking dividend payers" },
      ],
    });

    const first = pick(chapters, 0).chapter;
    const next = pick(chapters, 1).chapter;

    await prisma.planItem.update({
      data: { status: "testedOut" },
      where: { id: pick(items, 0).id },
    });

    const { result, writes } = await countDatabaseStatements(() =>
      getPathChapterView({ chapterId: first.id, goalId: goal.id }),
    );

    expect(writes).toBe(0);

    expect(result).toMatchObject({
      chapter: {
        chapter: { chapterId: first.id, state: "current" },
        lessons: [
          { lessonId: pick(lessons, 0).id, plan: "planned", state: "done" },
          { lessonId: pick(lessons, 1).id, plan: "planned", state: "next" },
          ...lessons.slice(2, 6).map(({ id }) => ({ lessonId: id })),
        ],
        nextChapterId: next.id,
      },
      status: "ready",
    });

    expect(
      pathChapterViewSchema.safeParse(result.status === "ready" && result.chapter).success,
    ).toBe(true);

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { chapterId: first.id, kind: "lesson", plan: { goalId: goal.id } },
    });

    await expect(
      getPathChapterView({ chapterId: next.id, goalId: goal.id }),
    ).resolves.toMatchObject({ chapter: { chapter: { state: "upcoming" } } });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { kind: "boss", phase: 0, plan: { goalId: goal.id } },
    });

    await expect(
      getPathChapterView({ chapterId: next.id, goalId: goal.id }),
    ).resolves.toMatchObject({ chapter: { chapter: { state: "current" } } });
  });
});
