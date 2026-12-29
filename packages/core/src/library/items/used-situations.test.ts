import { randomUUID } from "node:crypto";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { LIBRARY_BANK } from "../items/question-bank";
import { loadUsedSituations } from "./used-situations";

function caseItem({ context, ...attrs }: Parameters<typeof itemFixture>[0] & { context: string }) {
  return itemFixture({ ...attrs, content: { ...choiceItemContent(), context } });
}

describe(loadUsedSituations, () => {
  it("only includes the mock reserve when a writer requests it", async () => {
    const skill = await skillFixture();
    await caseItem({ context: "Reserved case.", heldFor: "mock", skillId: skill.id });

    const [practice, writing] = await Promise.all([
      loadUsedSituations({ bank: LIBRARY_BANK, skillIds: [skill.id] }),
      loadUsedSituations({ bank: LIBRARY_BANK, includeMockReserve: true, skillIds: [skill.id] }),
    ]);

    expect(practice.get(skill.id)).toStrictEqual([]);
    expect(writing.get(skill.id)).toStrictEqual(["Reserved case."]);
  });

  it("lists the cases of every question its learner can be served, and none of another exam's or field's", async () => {
    const [skill, exam, otherExam] = await Promise.all([
      skillFixture(),
      examBlueprintFixture({ identityKey: `exam-${randomUUID()}` }),
      examBlueprintFixture({ identityKey: `exam-${randomUUID()}` }),
    ]);

    await Promise.all([
      caseItem({ context: "General case.", skillId: skill.id }),
      caseItem({ context: "This exam's case.", examBlueprintId: exam.id, skillId: skill.id }),
      caseItem({ context: "Other exam's case.", examBlueprintId: otherExam.id, skillId: skill.id }),
      caseItem({ context: "Nursing case.", field: "nursing", skillId: skill.id }),
      caseItem({ context: "Law case.", field: "law", skillId: skill.id }),
      caseItem({ context: "Retired case.", retiredAt: new Date(), skillId: skill.id }),
    ]);

    const [forExam, forField] = await Promise.all([
      loadUsedSituations({ bank: LIBRARY_BANK, examBlueprintId: exam.id, skillIds: [skill.id] }),
      loadUsedSituations({ bank: LIBRARY_BANK, field: "nursing", skillIds: [skill.id] }),
    ]);

    expect(forExam.get(skill.id)?.toSorted()).toStrictEqual(["General case.", "This exam's case."]);
    expect(forField.get(skill.id)?.toSorted()).toStrictEqual(["General case.", "Nursing case."]);
  });
});
