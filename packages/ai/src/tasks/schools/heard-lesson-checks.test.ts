import { describe, expect, it } from "vitest";
import { findHeardLessonProblems } from "./heard-lesson-checks";
import { type HeardLesson, type HeardOption, type HeardScreen } from "./heard-lesson-schema";

const picture = { alt: "A duck.", counted: null, prompt: "One white duck." };
const about = { parts: [1], skill: 1, words: null };

const see: HeardScreen = { ...about, kind: "see", picture, says: "This is a duck." };

const option = (says: string, isRight = false, prompt = `One ${says}.`): HeardOption => ({
  feedback: `That's ${says}.`,
  isRight,
  picture: { alt: says, counted: null, prompt },
  says,
});

const pick = (options: HeardOption[]): HeardScreen => ({
  ...about,
  kind: "pick",
  options,
  picture: null,
  says: "Which one swims?",
  standsAlone: true,
});

const good = pick([option("a duck", true), option("a chair")]);
const lesson: HeardLesson = { screens: [see, see, good, see, good] };

const stops = (screens: HeardScreen[], partCount = 1) =>
  findHeardLessonProblems({ lesson: { screens }, partCount, skillCount: 1 }).flatMap((found) =>
    found.stops ? [found.problem] : [],
  );

const withLast = (screen: HeardScreen) => [...lesson.screens.slice(0, -1), screen];

describe(findHeardLessonProblems, () => {
  it("lets a lesson a child can do with the words covered through", () => {
    expect(stops(lesson.screens)).toStrictEqual([]);
  });

  it.each([
    ["two right answers", pick([option("a duck", true), option("a swan", true)])],
    ["no right answer", pick([option("a cup"), option("a chair")])],
    [
      "more than fits a phone",
      pick([option("a duck", true), option("a cup"), option("a chair"), option("a hat")]),
    ],
    ["two answers that sound the same", pick([option("a duck", true), option("A duck")])],
    [
      "answers told apart only by reading",
      pick([
        option("the first", true, "The letter A."),
        option("the second", false, "The letter B."),
      ]),
    ],
    [
      "something written in a picture",
      { ...good, picture: { ...picture, prompt: 'A sign: "Go"' } },
    ],
    [
      "more words than a child can skip",
      { ...good, words: "one two three four five six seven eight nine" },
    ],
    [
      "a count nobody can draw",
      { ...good, picture: { ...picture, counted: { groups: [9, 9], look: "yellow duck" } } },
    ],
  ])("sends back %s", (_, screen) => {
    expect(stops(withLast(screen))).not.toHaveLength(0);
  });

  it("reads a picture that asks for nothing written as one", () => {
    const quiet = { ...picture, prompt: "One white duck, with no words or letters in it." };

    expect(stops(withLast({ ...good, picture: quiet }))).toStrictEqual([]);
  });

  it("sends back one that leaves out part of what the curriculum asks", () => {
    expect(stops(lesson.screens, 2)).toHaveLength(2);
  });
});
