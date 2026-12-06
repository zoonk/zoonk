import { describe, expect, it } from "vitest";
import { getQuestionMaterial } from "./question-material";

const LONG = "A city that grows outward. ".repeat(20);

function question(overrides: Partial<Parameters<typeof getQuestionMaterial>[0]> = {}) {
  return { set: null, ...overrides };
}

describe(getQuestionMaterial, () => {
  it("is a recording for a set read aloud, whatever its transcript's length", () => {
    expect(
      getQuestionMaterial(question({ set: { kind: "text", listening: {} as never, text: LONG } })),
    ).toStrictEqual({ kind: "audio", long: false });
  });
});
