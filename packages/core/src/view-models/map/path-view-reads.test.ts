import { prisma } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { session as sessionBoundary } from "../../_test-utils/test-boundaries";
import { getPathGoalPreparation } from "../../preparation/get-goal-preparation";
import { seedPersonaCopy } from "../../seed/seed";
import { getPathProgressView } from "../progress/get-progress-view";
import { getPathSyllabusView } from "../syllabus/get-syllabus-view";
import { getFieldPathMapView } from "./get-field-map-view";

describe("ordered goal views", () => {
  it("reads the path views of a dated goal without writing or returning a schedule", async () => {
    const { goalId, userId } = await seedPersonaCopy({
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
});
