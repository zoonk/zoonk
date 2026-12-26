import { listAsks } from "./list-asks";
import { type LawCard, type RequirementPlace } from "./requirement-contract";
import { type LawRules, listRules } from "./rules";
import { EUROPEAN_UNION, type Place, holdsIn } from "./where";

const KINGDOM: readonly Place[] = ["ENG", "SCT", "WLS", "NIR"].map((region) => ({
  country: "GB",
  region,
}));

/** A region no country has, so whoever reads as it hears what a law says to every place it doesn't name. */
const UNNAMED_REGION = "-";

/** What a law says in one place, or in several where it says the same. With no `places`, everywhere it doesn't name. */
export type LawView = { askIds: string[]; places: Place[]; rules: LawRules };

function toKey({ country, region }: Place): string {
  return [country, region].filter(Boolean).join("-");
}

function listNested(value: unknown): RequirementPlace[] {
  if (typeof value !== "object" || value === null) {
    return [];
  }

  return "country" in value && typeof value.country === "string"
    ? [{ country: value.country, ...("region" in value && { region: String(value.region) }) }]
    : Object.values(value).flatMap((child) => listNested(child));
}

/** Those the card says something of its own about, its texts included. */
function listNamed({
  asks,
  before,
  cost,
  groups,
  online,
  places,
  proof,
  texts,
  who,
}: LawCard): Place[] {
  const said = listNested([
    asks,
    before,
    cost,
    groups,
    online,
    proof,
    texts.map(({ place }) => place),
    who.leavesOut,
  ]);

  const own = [...places.map(({ country, region }) => ({ country, region })), ...said].filter(
    ({ country, region }) =>
      region !== undefined || (country !== places[0]?.country && country !== "EU"),
  );

  const named = [...new Map(own.map((place) => [toKey(place), place])).values()];
  const inKingdom = named.some(({ country }) => country === "GB");
  return inKingdom ? KINGDOM.filter((place) => holdsIn(places, place) === "yes") : named;
}

/** Whether a card says something to one of a country's states alone. */
export function namesStateOf(card: LawCard, country: string): boolean {
  return listNamed(card).some((place) => place.country === country && place.region !== undefined);
}

/** Whether what a card says there turns on a state nobody said yet. */
export function asksStateFor(card: LawCard, { country, region }: Place): boolean {
  return !region && holdsIn(card.places, { country }) !== "no" && namesStateOf(card, country);
}

/** Somewhere the law holds and the card says nothing of its own about. None where it names every place it's for. */
function findUnnamed({ places }: LawCard, named: readonly Place[]): Place | null {
  const [first] = places;

  if (!first || places.every(({ region }) => region) || first.country === "GB") {
    return null;
  }

  if (first.country !== "EU") {
    return { country: first.country, region: UNNAMED_REGION };
  }

  const country = [...EUROPEAN_UNION].find(
    (code) =>
      holdsIn(places, { country: code }) === "yes" &&
      !named.some((place) => place.country === code),
  );

  return country ? { country } : null;
}

function toView(card: LawCard, place: Place): Omit<LawView, "places"> {
  return {
    askIds: listAsks(card, { place }).map(({ id }) => id),
    rules: listRules(card, { place }),
  };
}

/** What a card says, place by place, for a page anybody opens: a reader meets the lines of one at a time. */
export function listLawViews(card: LawCard): LawView[] {
  const named = listNamed(card);
  const unnamed = findUnnamed(card, named);
  const views = named.map((place) => ({ ...toView(card, place), place }));

  const same = Map.groupBy(views, ({ askIds, rules }) =>
    JSON.stringify({ askIds, rules: { ...rules, place: null } }),
  );

  const grouped = [...same.values()].flatMap((some) => {
    const [first] = some;

    return first
      ? [{ askIds: first.askIds, places: some.map(({ place }) => place), rules: first.rules }]
      : [];
  });

  const rest = unnamed ? [{ ...toView(card, unnamed), places: [] }] : [];
  const all = [...grouped, ...rest];

  // A card for one place, or one that says the same everywhere, has one view.
  const [place] = card.places;
  return all.length > 0 || !place ? all : [{ ...toView(card, place), places: [] }];
}
