import { describe, expect, it } from "vitest";
import { EGE, EGE_WORDS } from "./_test-utils/ege-exam";
import { changedExamNames } from "./changed-exam-names";

describe(changedExamNames, () => {
  it("renames stored mocks when only a topic's wording changes, since a mock keeps its moved topics", () => {
    const after = { ...EGE_WORDS, Логарифмы: "Logs" };

    expect(changedExamNames(EGE, EGE_WORDS, after)).toMatchObject({
      histories: true,
      plans: true,
      results: false,
    });
  });

  it("renames stored mocks when only a section's tools change, since a mock shows them", () => {
    expect(
      changedExamNames(EGE, EGE_WORDS, { ...EGE_WORDS, Линейка: "A ruler and compass" }),
    ).toMatchObject({ histories: true });
  });

  it("changes nothing when no wording moved", () => {
    expect(changedExamNames(EGE, EGE_WORDS, EGE_WORDS)).toStrictEqual({
      histories: false,
      plans: false,
      results: false,
      writing: false,
    });
  });
});
