import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it } from "vitest";
import { READY_SITUATIONS } from "../../practice/ready/ready-situations";
import { getLawPicture } from "../../requirements/law-pictures";
import { lawCards } from "../../requirements/requirements";
import { readPictures } from "./read-pictures";

describe(readPictures, () => {
  it("names only pictures every lesson is offered, for each law and each ready practice", () => {
    const named = [
      ...lawCards.map((card) => getLawPicture(card)),
      ...READY_SITUATIONS.map(({ picture }) => picture),
    ];

    expect(named.filter((name) => !LIBRARY_PICTURES.has(name))).toStrictEqual([]);
  });

  it("shows a law's course with the picture it was given, and nothing for one without any", async () => {
    const own = await lessonIconFixture();
    const given = { cardId: "gb-fire", iconId: own.id };
    const none = { cardId: null, iconId: null };
    const pictureOf = await readPictures([given, none, null]);

    expect(pictureOf(given)).toMatchObject({ url: own.url });
    expect(pictureOf(none, given)).toMatchObject({ url: own.url });
    expect(pictureOf(none)).toBeNull();
  });
});
