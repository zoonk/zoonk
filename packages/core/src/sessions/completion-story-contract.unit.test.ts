import { describe, expect, it } from "vitest";
import fixtures from "../../fixtures/completion-stories.json";
import { libraryLessonCompletionSchema } from "../lesson-player/contract";
import { studyBlockCompletionSchema } from "./completion-contract";
import { studyCompletionQueueSchema } from "./completion-queue-contract";
import { completionStorySchema } from "./completion-story-contract";

describe("completion story fixtures", () => {
  const {
    "day-mistake-practice": dayPractice,
    "mistake-practice": practice,
    "standalone-lesson": standalone,
    ...blocks
  } = fixtures;

  it("parses the mistakes practice story", () => {
    expect(completionStorySchema.parse(practice.story)).toStrictEqual(practice.story);
    expect(studyCompletionQueueSchema.parse(dayPractice.queue)).toStrictEqual(dayPractice.queue);
  });

  it.each(Object.entries(blocks))("parses %s", (_, fixture) => {
    expect(studyBlockCompletionSchema.parse(fixture)).toStrictEqual(fixture);
  });

  it("parses a standalone lesson", () => {
    expect(libraryLessonCompletionSchema.parse(standalone)).toStrictEqual(standalone);
  });
});
