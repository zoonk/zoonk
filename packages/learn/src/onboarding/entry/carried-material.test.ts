import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { describe, expect, it } from "vitest";
import { toEarlyPaste } from "./carried-material";

const SYLLABUS = "Week 1: mitosis.\n".repeat(200);

describe(toEarlyPaste, () => {
  it("passes on what arrived before the box's code, with words typed beside it as words", () => {
    expect(toEarlyPaste({ early: SYLLABUS, words: `pass my bio exam ${SYLLABUS}` })).toStrictEqual({
      files: [],
      selectionLength: 0,
      text: SYLLABUS,
      words: "pass my bio exam",
    });
  });

  it("leaves words as words once the early text was edited within the goal's limit", () => {
    expect(toEarlyPaste({ early: "pass my bio exam", words: "pass my chem exam" })).toBeNull();
  });

  it("still passes on an edited early paste that's past the goal's limit, so it isn't sent as a goal", () => {
    const edited = SYLLABUS.slice(1);

    expect(edited.length).toBeGreaterThan(MAX_GOAL_PROMPT_LENGTH);

    expect(toEarlyPaste({ early: SYLLABUS, words: edited })).toStrictEqual({
      files: [],
      selectionLength: 0,
      text: edited,
      words: "",
    });
  });

  it("is nothing when the box held nothing before its code arrived", () => {
    expect(toEarlyPaste({ early: null, words: SYLLABUS })).toBeNull();
  });
});
