import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";

export function mockBlueprintFixture(mock: {
  sections: object[];
  timeLimitMinutes: number;
  totalQuestions: number;
}) {
  return examBlueprintFixture({
    structure: {
      formats: [],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "How it's scored", method: "raw" },
        ...mock,
      },
      rules: [],
      subjects: [],
    },
  });
}
