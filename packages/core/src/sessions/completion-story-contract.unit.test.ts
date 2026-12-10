import { describe, expect, it } from "vitest";
import fixtures from "../../fixtures/completion-stories.json";
import { libraryLessonCompletionSchema } from "../lesson-player/contract";
import { studyBlockCompletionSchema } from "./completion-contract";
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
    expect(completionStorySchema.parse(dayPractice.story)).toStrictEqual(dayPractice.story);
  });

  it.each(Object.entries(blocks))("parses %s", (_, fixture) => {
    expect(studyBlockCompletionSchema.parse(fixture)).toStrictEqual(fixture);
  });

  it("reads a saved missions beat with its retired bonus", () => {
    const story = fixtures["all-missions"].story;

    const old = {
      ...story,
      beats: story.beats.map((beat) =>
        beat.kind === "missions" ? { ...beat, bonus: { amount: 50, paid: true } } : beat,
      ),
    };

    expect(completionStorySchema.parse(old)).toStrictEqual(story);
  });

  it("parses a standalone lesson", () => {
    expect(libraryLessonCompletionSchema.parse(standalone)).toStrictEqual(standalone);
  });
});
