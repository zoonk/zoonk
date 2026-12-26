import { describe, expect, it } from "vitest";
import { readCardIn } from "./card-in";
import { asksStateFor, listLawViews, listLeftOut, listOrdered } from "./law-views";
import { readLawName, readWhom } from "./laws-here";
import { listAsks } from "./list-asks";
import { type LawCard } from "./requirement-contract";
import { lawCards } from "./requirements";
import { listRules } from "./rules";
import { type Place, holdsIn } from "./where";

/** Every state a card is for or cites a law of, and countries of the Union, one we read no law of its own of included. */
const PLACES: Place[] = [
  ...new Map(
    lawCards
      .flatMap(({ places, texts }) => [...places, ...texts.flatMap(({ place = [] }) => place)])
      .filter(({ country }) => country !== "EU")
      .map(({ country, region }) => [`${country}-${region}`, { country, region }] as const),
  ).values(),
  { country: "SE" },
];

/** A company says its state before a law that turns on it says a thing. */
const HERE = lawCards.flatMap((card) =>
  PLACES.filter((place) => holdsIn(card.places, place) === "yes" && !asksStateFor(card, place)).map(
    (place) => ({ card, id: card.id, place, where: place.region ?? place.country }),
  ),
);

function isSame(one: Place, other: Place): boolean {
  return one.country === other.country && one.region === other.region;
}

/** What a company there meets in the app. */
function readThere(card: LawCard, place: Place) {
  const { asks, groups, online } = readCardIn(card, place);
  const askIds = new Set(listAsks(card, { place }).map(({ id }) => id));

  return {
    asks: asks.filter(({ id }) => askIds.has(id)).map(({ words }) => words),
    groups: groups.map(({ who }) => who),
    leftOut: listLeftOut(card, place),
    name: readLawName(card, place),
    online: online.map((clause) => (clause.kind === "says" ? clause.words : clause.kind)),
    ordered: listOrdered(card, place),
    rules: { ...listRules(card, { place }), place: null },
    whom: readWhom(card, place),
  };
}

describe(listLawViews, () => {
  it.each(HERE)(
    "tells a reader in $where all that $id tells a company there",
    ({ card, place }) => {
      const views = listLawViews(card);

      const theirs =
        views.find(({ places }) => places.some((one) => isSame(one, place))) ??
        views.find(({ places }) => places.length === 0);

      expect(theirs && readThere(card, theirs.rules.place)).toStrictEqual(readThere(card, place));
    },
  );
});

describe(listLeftOut, () => {
  it.each(HERE.filter(({ card }) => card.who.leavesOut))(
    "has the words of $where’s own law for whom $id leaves out",
    ({ card, place }) => {
      const bare = listLeftOut(card, place).filter(({ from }) => from.length === 0);

      expect(bare.map(({ words }) => words.en)).toStrictEqual([]);
    },
  );
});
