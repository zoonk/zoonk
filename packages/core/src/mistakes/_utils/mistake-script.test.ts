import { describe, expect, it } from "vitest";
import { mistakeLearnerText } from "./mistake-script";

describe(mistakeLearnerText, () => {
  it("keeps a correction's quote of the learner's words, never its right ones", () => {
    const correction = { right: "Добро вече", wrong: "Добар ноћ" };

    expect([
      mistakeLearnerText("wrong", correction),
      mistakeLearnerText("right", correction),
    ]).toStrictEqual([true, false]);
  });
});
