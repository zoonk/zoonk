import { describe, expect, it } from "vitest";
import {
  asksRegion,
  findLawHere,
  listLawsHere,
  listNearSubjects,
  listWorkHere,
  readWhoLine,
} from "./laws-here";
import { ACTIVITIES } from "./requirement-contract";
import { lawCards } from "./requirements";
import { type Place, holdsIn } from "./where";

const NEW_YORK = { country: "US", region: "NY" };

const REGIONS = [
  ...new Map(
    lawCards
      .flatMap(({ places }) => places)
      .filter(({ country }) => country !== "EU")
      .map(({ country, region }) => [
        `${country}-${region}`,
        { country, ...(region && { region }) },
      ]),
  ).values(),
];

/** Everywhere we read a law, a country of the Union we read none of its own of included. */
const PLACES: Place[] = [...REGIONS, { country: "IT" }, { country: "PL" }, { country: "SE" }];

function listIds(sections: ReturnType<typeof listLawsHere>): string[] {
  return sections.flatMap(({ cards }) => cards.map(({ id }) => id));
}

function listAdvised(place: Place): string[] {
  return listIds(listLawsHere(place, []).filter(({ about }) => about.kind === "noLaw"));
}

describe(listLawsHere, () => {
  it.each(PLACES)("leaves no law of $country $region out, whatever was ticked", (place) => {
    const all = lawCards.filter(({ places }) => holdsIn(places, place) === "yes");

    for (const work of [[], ["food" as const], [...ACTIVITIES]]) {
      expect(new Set(listIds(listLawsHere(place, work)))).toStrictEqual(
        new Set(all.map(({ id }) => id)),
      );
    }
  });

  it("says each law once, but for a city’s part of its state’s", () => {
    const sections = listLawsHere(NEW_YORK, ["food"]);
    const ids = listIds(sections.filter(({ about }) => about.kind !== "city"));

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("puts what was ticked under its own name, after what’s for everybody", () => {
    const abouts = listLawsHere(NEW_YORK, ["retail", "food"]).map(({ about }) => about);

    expect(abouts.slice(0, 4)).toStrictEqual([
      { kind: "everybody" },
      { activity: "retail", isPicked: true, kind: "work" },
      { activity: "food", isPicked: true, kind: "work" },
      { kind: "city", place: { city: "New York", country: "US", region: "NY" } },
    ]);
  });

  it("has New York City’s laws under its name for a company in Albany too", () => {
    const city = listLawsHere(NEW_YORK, []).find(({ about }) => about.kind === "city");

    expect(city?.cards.map(({ id }) => id)).toContain("us-food-managers");
  });

  it("keeps what no law orders apart, and with the laws where one orders it of some", () => {
    expect(listAdvised({ country: "ES" })).toContain("eu-corruption");
    expect(listAdvised({ country: "PT" })).not.toContain("eu-corruption");
  });
});

describe(listWorkHere, () => {
  it("offers only kinds of work some law of the place is about", () => {
    expect(listWorkHere(NEW_YORK)).toContain("retail");
    expect(listWorkHere(NEW_YORK)).not.toContain("motorcycleDeliveries");
    expect(listWorkHere({ country: "BR" })).toContain("motorcycleDeliveries");
  });
});

describe(readWhoLine, () => {
  it("says the number of each place", () => {
    const hotels = lawCards.find(({ id }) => id === "us-hotels");
    const line = (region: string) => hotels && readWhoLine(hotels, { country: "US", region }).en;

    expect(line("MD")).toContain("4 rooms");
    expect(line("TX")).toContain("11 rooms");
    expect(line("MN")).toBe("Everybody you employ there");
  });
});

describe(asksRegion, () => {
  it("asks only where states have laws of their own", () => {
    expect(asksRegion({ country: "US" })).toBe(true);
    expect(asksRegion({ country: "GB" })).toBe(true);
    expect(asksRegion(NEW_YORK)).toBe(false);
    expect(asksRegion({ country: "BR" })).toBe(true);
    expect(asksRegion({ country: "PT" })).toBe(false);
  });
});

describe(findLawHere, () => {
  it("finds one law for each subject in each place", () => {
    const twice = PLACES.flatMap((place) => {
      const here = lawCards.filter(
        ({ places }) =>
          holdsIn(
            places.filter(({ city }) => !city),
            place,
          ) === "yes",
      );

      return [...Map.groupBy(here, ({ subject }) => subject)]
        .filter(([, cards]) => cards.length > 1)
        .map(([subject]) => `${place.country} ${place.region}: ${subject}`);
    });

    expect(twice).toStrictEqual([]);
  });

  it.each(PLACES)("never answers with another place’s in $country $region", (place) => {
    const wrong = lawCards.flatMap((card) => {
      const law = findLawHere(card, place);

      return law.kind === "here" &&
        (holdsIn(law.card.places, place) !== "yes" ||
          !listNearSubjects(card.subject).includes(law.card.subject))
        ? [card.id]
        : [];
    });

    expect(wrong).toStrictEqual([]);
  });

  it("asks for the state first where it could change the answer", () => {
    const harassment = lawCards.find(({ id }) => id === "us-harassment-new-york");

    expect(harassment && findLawHere(harassment, { country: "US" })).toStrictEqual({
      country: "US",
      kind: "askRegion",
    });
  });
});
