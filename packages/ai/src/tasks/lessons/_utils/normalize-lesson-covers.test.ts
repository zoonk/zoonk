import { describe, expect, it } from "vitest";
import {
  type CoverLesson,
  type RawLessonCovers,
  normalizeLessonCovers,
} from "./normalize-lesson-covers";

const lessons = [{ title: "Tides" }, { title: "Currents" }, { title: "Waves" }];

function normalize({
  covered = lessons,
  drawn,
  names = ["When the sea rises", "Moving water", "Wind on water"],
  pictures,
}: {
  covered?: CoverLesson[];
  drawn?: ReadonlySet<string>;
  names?: string[];
  pictures: string[][];
}) {
  const raw: RawLessonCovers = {
    covers: pictures.map((choices, index) => ({
      lesson: index + 1,
      line: `Line ${index + 1}.`,
      pictures: choices,
    })),
    sets: names.map((title, index) => ({ from: index + 1, title })),
  };

  return normalizeLessonCovers({ chapterTitle: "The sea", drawn, lessons: covered, raw });
}

describe(normalizeLessonCovers, () => {
  it("draws only pictures lessons draw from, none twice, and keeps every first choice it can", () => {
    const covers = normalize({
      pictures: [
        ["golden unicorn", "anchor", "bell"],
        ["bucket", "clock", "cloud"],
        ["anchor", "sun", "cloud"],
      ],
    });

    expect(covers.map((cover) => cover.picture)).toStrictEqual(["bell", "bucket", "anchor"]);
  });

  it("takes a lesson's next picture when its first is another lesson's", () => {
    const covers = normalize({
      pictures: [["anchor"], ["Anchor", "bucket", "clock"], ["bucket", "cloud"]],
    });

    expect(covers.map((cover) => cover.picture)).toStrictEqual(["anchor", "clock", "bucket"]);
  });

  it("leaves a set without a name that already says something else in the chapter", () => {
    const pictures = [["anchor"], ["bucket"], ["cloud"]];

    expect(
      normalize({ names: ["The sea", "Moving water.", "moving water"], pictures }).map(
        (cover) => cover.setTitle,
      ),
    ).toStrictEqual([null, "Moving water", null]);

    expect(
      normalize({ names: ["Tides", "Moving water"], pictures }).map((cover) => cover.setTitle),
    ).toStrictEqual([null, "Moving water", null]);
  });

  it("takes the first of a lesson's pictures that's drawn", () => {
    const covers = normalize({
      drawn: new Set(["bell", "bucket", "clock"]),
      pictures: [["anchor", "bell"], ["bucket"], ["cloud", "sun"]],
    });

    expect(covers.map((cover) => cover.picture)).toStrictEqual(["bell", "bucket", null]);
  });

  it("keeps the covers a chapter already has, and takes nothing they show", () => {
    const covers = normalize({
      covered: [
        { title: "Tides" },
        { cover: { picture: "anchor", setTitle: "Moving water" }, title: "Currents" },
        { cover: { picture: null, setTitle: null }, title: "Waves" },
      ],
      names: ["Moving water", "Rivers in the sea", "Wind on water"],
      pictures: [["anchor", "bell"], ["bucket"], ["cloud"]],
    });

    expect(covers).toMatchObject([
      { picture: "bell", setTitle: null },
      { picture: "anchor", setTitle: "Moving water" },
      { picture: null, setTitle: null },
    ]);
  });

  it("fails when a lesson got no line, so the step writes the chapter again", () => {
    expect(() => normalize({ pictures: [["anchor"], ["bucket"]] })).toThrow(
      "No cover line for lesson 3 of 3",
    );
  });
});
