import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { blueprintStructure, subject } from "../../library/exams/_test-utils/exam-structure";
import { loadLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { toExamPage } from "./to-exam-page";

describe(toExamPage, () => {
  it("lists a choice that sits inside a subject, and no other part of one", async () => {
    const { id } = await examBlueprintFixture({
      language: "en",
      structure: blueprintStructure({
        subjects: [
          subject("Languages", { questions: 45 }),
          subject("Literature", { partOf: "Languages" }),
          subject("English", { choiceGroup: "Foreign language", partOf: "Languages" }),
          subject("Spanish", { choiceGroup: "Foreign language", partOf: "Languages" }),
        ],
      }),
    });

    const blueprint = await loadLearnerBlueprint({
      examBlueprintId: id,
      language: "en",
      wording: "store",
    });

    const [part] = blueprint ? toExamPage({ now: new Date(), readings: [blueprint] }).parts : [];

    expect(part?.subjects.map(({ name }) => name)).toStrictEqual(["Languages"]);

    expect(part?.choices).toMatchObject([
      { name: "Foreign language", options: [{ name: "English" }, { name: "Spanish" }], take: 1 },
    ]);
  });
});
