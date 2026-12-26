import { describe, expect, it } from "vitest";
import { listSaid } from "./claims";
import { findRoundEnd, getClock, listClocks } from "./clocks";
import { findLawCard } from "./requirements";
import { listRules, listTextsHere } from "./rules";
import { type LawReader } from "./where";

function findCard(id: string) {
  const card = findLawCard(id);

  if (!card) {
    throw new Error(`There's no card ${id}`);
  }

  return card;
}

function listHours(id: string, schedule?: string) {
  const card = findCard(id);
  const { groups } = listRules(card, { place: { country: "BR" }, schedule });

  return groups.map((group) => {
    const claim = card.groups.find((one) => one.id === group.id)?.lasts ?? [];
    const said = group.lasts.flatMap((place) => claim[place] ?? []);
    return said.flatMap((clause) => (clause.kind === "says" ? [clause.minutes] : []));
  });
}

const day = (iso: string) => new Date(iso);

describe(getClock, () => {
  const california = { place: { country: "US", region: "CA" } };
  const york = { place: { country: "US", region: "NY" } };
  const illinois = { place: { country: "US", region: "IL" } };
  const spain = { place: { country: "ES" } };

  it("gives somebody hired for two months in California whichever comes first, 30 days or 100 hours", () => {
    const card = findCard("us-harassment-california");

    // Nobody but the company knows how many hours they work, so the law's words stand and no day is made up.
    expect(getClock(card, { ...california, groups: ["short-jobs"] }).dueIn).toBeNull();

    expect(getClock(card, { ...california, groups: ["everybody"] }).dueIn).toStrictEqual({
      count: 6,
      unit: "months",
    });

    expect(getClock(card, { ...california, groups: ["everybody", "managers"] })).toMatchObject({
      everyMonths: 24,
      often: "says",
    });
  });

  it("dates a law by the schedule a company picked, and sets no date while it doesn’t know", () => {
    const card = findCard("us-shop-violence-new-york");
    const often = (schedule: string | null) => getClock(card, { ...york, schedule });

    expect(often("small")).toMatchObject({ everyMonths: 24, often: "says" });
    expect(often("large")).toMatchObject({ everyMonths: 12, often: "says" });
    expect(often(null)).toMatchObject({ everyMonths: null, often: "undecided" });
  });

  it("makes no date of a clause whose condition only the reader knows", () => {
    const members = { groups: ["members"], place: { country: "BR" } };

    expect(getClock(findCard("br-cipa"), members)).toMatchObject({ dueIn: null, everyMonths: 12 });
  });

  it.each(["eu-job-safety", "eu-office-safety"])(
    "never makes the day somebody starts of $0 in Portugal, whose law names no day for the training",
    (id) => {
      const clocks = listClocks(findCard(id), { place: { country: "PT" } });

      expect(clocks.map(({ dueIn }) => dueIn)).toStrictEqual(clocks.map(() => null));
    },
  );

  it("repeats Germany’s lesson on chemicals every year and wants it signed, and says so of no other country", () => {
    const card = findCard("eu-chemicals");
    const germany = { place: { country: "DE" } };

    const fields = (reader: LawReader) =>
      listSaid(card.proof.keeps, reader).flatMap((clause) => clause.fields);

    expect(getClock(card, germany)).toMatchObject({ dueIn: null, everyMonths: 12 });
    expect(fields(germany)).toContain("personSignature");
    expect(getClock(card, spain)).toMatchObject({ everyMonths: null, often: "says" });
    expect(fields(spain)).toStrictEqual([]);
  });

  it("gives people who only leave in a fire no yearly training on extinguishers", () => {
    const fire = findCard("us-fire");

    expect(getClock(fire, { ...york, groups: ["everybody-leaves"] }).everyMonths).toBeNull();
    expect(getClock(fire, { ...york, groups: ["everybody"] }).everyMonths).toBe(12);
  });

  it("ends Chicago’s round with the city’s own year, and the rest of Illinois’ a year from the day", () => {
    const card = findCard("us-harassment-illinois");

    const endOf = (schedule: string, doneOn: string) => {
      const { everyMonths, season } = getClock(card, { ...illinois, schedule });
      return everyMonths && findRoundEnd(day(doneOn), { months: everyMonths, season });
    };

    expect(endOf("chicago", "2026-07-01")).toStrictEqual(day("2028-06-30"));
    expect(endOf("chicago", "2027-06-30")).toStrictEqual(day("2028-06-30"));
    expect(endOf("chicago", "2027-07-02")).toStrictEqual(day("2029-06-30"));
    expect(endOf("illinois", "2026-07-05")).toStrictEqual(day("2027-07-05"));
  });
});

describe(listTextsHere, () => {
  it("opens Northern Ireland’s law in Belfast, and Great Britain’s in Glasgow", () => {
    const safety = findCard("gb-safety-basics");
    const open = (region: string) => listTextsHere(safety, { place: { country: "GB", region } })[0];

    expect(open("NIR")).toBe("safety-northern-ireland");
    expect(open("SCT")).toBe("safety-regulations-1999");
  });

  it("opens New York City’s own text, and not another state’s", () => {
    const there = { place: { country: "US", region: "NY" } };

    expect(listTextsHere(findCard("us-food-managers"), there)[0]).toBe("nyc-health-code-81");
  });
});

describe(listRules, () => {
  it("tells whoever renews a training its own hours, beside the first time’s", () => {
    expect(listHours("br-confined-spaces")).toStrictEqual([
      [960, 480],
      [2400, 480],
    ]);
  });

  it("gives a gas station its hours, and never gives them to a plant", () => {
    expect(listHours("br-fuel", "gas-station")).toStrictEqual([[720, 240], [240], [240], [180]]);

    expect(listHours("br-fuel", "other-place")).toStrictEqual([
      ["inWords"],
      [240],
      ["inWords"],
      ["inWords"],
    ]);
  });
});
