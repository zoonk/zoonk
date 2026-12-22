import { describe, expect, it, vi } from "vitest";
import { groundedFeedback } from "./writing-feedback";

vi.mock("server-only", () => ({}));

describe(groundedFeedback, () => {
  it("never attributes words from the lesson, a sample or across two fields to the learner", () => {
    const input = {
      language: "en",
      lesson: ["An account can become fiction."],
      parts: [
        { label: "Title", sample: "The towel", text: "A butterfly" },
        { label: "Scene", sample: "It landed.", text: "flew in." },
      ],
      prompt: "Write a story.",
      situation: "In a bedroom.",
    };

    const explanation = "An event starts the story.";

    for (const quote of ["The towel", "become fiction", "A butterfly flew in.", "Title", " "]) {
      expect(groundedFeedback(input, { explanation, kind: "strength", quote })).toBeNull();
    }

    expect(groundedFeedback(input, { explanation, quote: "flew in." })).toBeNull();

    expect(
      groundedFeedback(input, { explanation, kind: "strength", quote: "flew in." }),
    ).toStrictEqual({ explanation, kind: "strength", quote: "flew in." });
  });
});
