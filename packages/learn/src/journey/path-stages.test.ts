import { describe, expect, it } from "vitest";
import { getPathStageMark } from "./path-stages";

describe(getPathStageMark, () => {
  it("marks a stage the learner left with lessons done as started, though the plan moved on", () => {
    expect(getPathStageMark({ lessonsDone: 3, state: "upcoming" })).toBe("started");
  });

  it("marks a stage with no lesson done as untouched", () => {
    expect(getPathStageMark({ lessonsDone: 0, state: "upcoming" })).toBe("untouched");
  });

  it("marks the learner's place as started before they do a lesson there", () => {
    expect(getPathStageMark({ lessonsDone: 0, state: "current" })).toBe("started");
  });

  it("marks a stage with every lesson done or known as finished", () => {
    expect(getPathStageMark({ lessonsDone: 5, state: "done" })).toBe("finished");
  });
});
