import { describe, expect, it } from "vitest";
import { parseStoredUnderstanding } from "./stored-understanding";

describe(parseStoredUnderstanding, () => {
  it("reads a reason the app no longer asks about as a plain unclear goal", () => {
    expect(parseStoredUnderstanding({ status: "unclear", unclearReason: "task" })).toStrictEqual({
      choices: [],
      question: "",
      status: "unclear",
    });
  });
});
