import { describe, expect, it } from "vitest";
import { mockCandidate } from "./_test-utils/mock-candidate";
import { type MockCandidate } from "./mock-plan";
import { splitPartShares } from "./mock-subject-shares";

function skill(area: string): MockCandidate {
  return mockCandidate({ area, itemFormat: "trueFalse", itemId: `${area}#0`, skillId: area });
}

describe(splitPartShares, () => {
  it("splits a nested subject in two parts once per parent part", () => {
    const shares = splitPartShares({
      candidates: [skill("Languages"), skill("English")],
      shares: [
        { group: "P1", name: "Languages", questions: 20 },
        { group: "P2", name: "Languages", questions: 10 },
        { group: "P1", name: "English", partOf: "Languages", questions: null },
        { group: "P2", name: "English", partOf: "Languages", questions: null },
      ],
    });

    expect(shares.map(({ group, name, questions }) => ({ group, name, questions }))).toStrictEqual([
      { group: "P1", name: "Languages", questions: 10 },
      { group: "P2", name: "Languages", questions: 5 },
      { group: "P1", name: "English", questions: 10 },
      { group: "P2", name: "English", questions: 5 },
    ]);
  });

  it("splits a nested subject only in the parent's parts it names", () => {
    const shares = splitPartShares({
      candidates: [skill("Languages"), skill("English")],
      shares: [
        { group: "P1", name: "Languages", questions: 20 },
        { group: "P2", name: "Languages", questions: 10 },
        { group: "P1", name: "English", partOf: "Languages", questions: null },
      ],
    });

    expect(shares.map(({ group, name, questions }) => ({ group, name, questions }))).toStrictEqual([
      { group: "P1", name: "Languages", questions: 10 },
      { group: "P2", name: "Languages", questions: 10 },
      { group: "P1", name: "English", questions: 10 },
    ]);
  });

  it("estimates a nested subject only in the parts that give it no count", () => {
    const shares = splitPartShares({
      candidates: [skill("Languages"), skill("English")],
      shares: [
        { group: "P1", name: "Languages", questions: 20 },
        { group: "P2", name: "Languages", questions: 10 },
        { group: "P1", name: "English", partOf: "Languages", questions: 5 },
        { group: "P2", name: "English", partOf: "Languages", questions: null },
      ],
    });

    expect(shares.map(({ group, name, questions }) => ({ group, name, questions }))).toStrictEqual([
      { group: "P1", name: "Languages", questions: 20 },
      { group: "P2", name: "Languages", questions: 5 },
      { group: "P1", name: "English", questions: 5 },
      { group: "P2", name: "English", questions: 5 },
    ]);
  });
});
