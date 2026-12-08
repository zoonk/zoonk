import { randomUUID } from "node:crypto";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { NO_EXAM_PICKS } from "../../exams/choices/exam-choices";
import { loadExamChoiceViews } from "../../exams/choices/load-exam-choices";
import { loadTargetCutoff } from "../../exams/cutoffs/load-target-cutoff";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { readLearnerExamBlueprint } from "./read-exam-blueprint";

describe("shared blueprint reads", () => {
  it("passes known blueprint and choice facts to helpers without reading them again", async () => {
    const blueprint = await examBlueprintFixture();
    const goal = { examBlueprintId: blueprint.id, id: randomUUID(), language: blueprint.language };

    const localized = await readLearnerExamBlueprint({
      blueprintId: blueprint.id,
      language: goal.language,
    });

    const counts = await countDatabaseStatements(async () =>
      Promise.all([
        loadExamStructure(goal, { blueprint: localized, picks: NO_EXAM_PICKS }),
        loadExamChoiceViews({ blueprint: localized, goal, picks: NO_EXAM_PICKS }),
        loadTargetCutoff({
          blueprint: localized,
          details: {},
          examBlueprintId: blueprint.id,
          language: goal.language,
        }),
      ]),
    );

    expect(counts).toMatchObject({ statements: 0, writes: 0 });

    const fresh = await countDatabaseStatements(() =>
      loadTargetCutoff({ details: {}, examBlueprintId: blueprint.id, language: goal.language }),
    );

    expect(fresh).toMatchObject({ result: null, writes: 0 });
  });
});
