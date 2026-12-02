import { describe, expect, it } from "vitest";
import fixtures from "../../fixtures/completion-stories.json";
import { libraryLessonCompletionSchema } from "../lesson-player/contract";
import { studyBlockCompletionSchema } from "./completion-contract";
import { completionStorySchema } from "./completion-story-contract";

describe("completion story fixtures", () => {
  const { "mistake-practice": practice, "standalone-lesson": standalone, ...blocks } = fixtures;

  it("parses the mistakes practice story", () => {
    expect(completionStorySchema.parse(practice.story)).toStrictEqual(practice.story);
  });

  it.each(Object.entries(blocks))("parses %s", (_, fixture) => {
    expect(studyBlockCompletionSchema.parse(fixture)).toStrictEqual(fixture);
  });

  it("parses a standalone lesson", () => {
    expect(libraryLessonCompletionSchema.parse(standalone)).toStrictEqual(standalone);
  });
});
