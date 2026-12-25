import { type MockCandidate } from "../mock-plan";

/** A question a mock could ask that the learner never answered. */
export function mockCandidate(
  attrs: Partial<MockCandidate> & Pick<MockCandidate, "itemId">,
): MockCandidate {
  return {
    answered: false,
    area: null,
    difficulty: null,
    itemFormat: "multipleChoice",
    skillId: "skill",
    ...attrs,
  };
}
