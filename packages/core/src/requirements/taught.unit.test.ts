import { describe, expect, it } from "vitest";
import { listGroups } from "./clocks";
import { listLawViews } from "./law-views";
import { lawCards } from "./requirements";
import { findLawText } from "./rules";
import { listTaught } from "./taught";
import { holdsIn } from "./where";

const PAPERS = lawCards.flatMap((card) =>
  listLawViews(card).flatMap(({ rules: { place } }) =>
    listGroups(card, { place }).map(({ id }) => ({
      card,
      group: id,
      of: `${card.id} in ${[place.country, place.region].filter(Boolean).join("-")} for ${id}`,
      place,
    })),
  ),
);

const EVERY_WAY = { class: true, lessons: true };

describe("what a paper says of somebody", () => {
  it("names the law of the place it's for, for every law in every place", () => {
    const wrong = PAPERS.filter(({ card, place }) => {
      const law = findLawText(card, { place });
      return !law || (law.place && holdsIn([law.place].flat(), place) !== "yes");
    });

    expect(wrong.map(({ of }) => of)).toStrictEqual([]);
  });

  it("lists nothing another place asks, or that's for people somebody isn't", () => {
    const wrong = PAPERS.filter(({ card, group, place }) =>
      listTaught(card, { how: EVERY_WAY, reader: { groups: [group], place } }).some(
        ({ for: { groups, places } = {} }) =>
          (places && holdsIn(places, place) !== "yes") || (groups && !groups.includes(group)),
      ),
    );

    expect(wrong.map(({ of }) => of)).toStrictEqual([]);
  });

  it("claims of a class only what the law surely asks, and of lessons only what they teach", () => {
    const lines = PAPERS.flatMap(({ card, group, place }) => {
      const reader = { groups: [group], place };

      return [
        ...listTaught(card, { how: { class: true, lessons: false }, reader }).map(
          (ask) => ask.when === undefined && ask.by !== "company",
        ),
        ...listTaught(card, { how: { class: false, lessons: true }, reader }).map(
          ({ by }) => by === "lesson",
        ),
      ];
    });

    expect(lines.every(Boolean)).toBe(true);
  });
});
