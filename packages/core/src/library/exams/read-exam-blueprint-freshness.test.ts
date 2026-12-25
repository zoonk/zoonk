import { db, eq, foundRow, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { type getCachedLearnerBlueprintRow } from "./_utils/cached-blueprint-row";
import { readLearnerExamBlueprint } from "./read-exam-blueprint";

// Vitest does not apply Next.js's cache transform; model its argument-keyed cache at this boundary.
vi.mock("./_utils/cached-blueprint-row", async (importOriginal) => {
  const actual = await importOriginal<{
    getCachedLearnerBlueprintRow: typeof getCachedLearnerBlueprintRow;
  }>();

  const entries = new Map<string, ReturnType<typeof actual.getCachedLearnerBlueprintRow>>();

  return {
    getCachedLearnerBlueprintRow: (
      input: Parameters<typeof actual.getCachedLearnerBlueprintRow>[0],
    ) => {
      const key = JSON.stringify(input);
      const entry = entries.get(key) ?? actual.getCachedLearnerBlueprintRow(input);
      entries.set(key, entry);
      return entry;
    },
  };
});

describe("blueprints changed by another app", () => {
  it("shows the new exam date even while Main retains the previous row", async () => {
    const blueprint = await examBlueprintFixture({ examDate: new Date("2027-01-10") });

    const before = await readLearnerExamBlueprint({
      blueprintId: blueprint.id,
      language: blueprint.language,
    });

    expect(before?.examDate).toStrictEqual(blueprint.examDate);

    const updated = foundRow(
      await db
        .update(tables.examBlueprints)
        .set({
          examDate: new Date("2027-02-20"),
          updatedAt: new Date(blueprint.updatedAt.getTime() + 1000),
        })
        .where(eq(tables.examBlueprints.id, blueprint.id))
        .returning(),
    );

    const after = await readLearnerExamBlueprint({
      blueprintId: blueprint.id,
      language: blueprint.language,
    });

    expect(after?.examDate).toStrictEqual(updated.examDate);
  });
});
