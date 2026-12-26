import { normalizeHeader } from "./column-words";
import { normalizeName } from "./person-name";
import { type ListedPerson } from "./read-people";

export type PlannedPerson = Omit<
  ListedPerson,
  "lead" | "leads" | "mistyped" | "notDay" | "phone" | "row" | "sheet" | "unread"
> & { rows: number[] };

export type KnownPerson = {
  email: string | null;
  firstDay: string | null;
  fromList: boolean;
  hasCome: boolean;
  id: string;
  isFixed: boolean;
  language: string | null;
  /** The teams they lead. */
  leads: string[];
  name: string;
  number: string | null;
  place: string | null;
  teams: string[];
};

export type PersonChange = {
  after: Partial<
    Pick<KnownPerson, "email" | "firstDay" | "language" | "name" | "number" | "place">
  >;
  id: string;
  name: string;
  teams: string[];
};

function isNewer<Value>(listed: Value | null, saved: Value | null): listed is Value {
  return listed !== null && listed !== saved;
}

export function findChange(person: PlannedPerson, known: KnownPerson): PersonChange {
  const { email, firstDay, language, name, number, place } = person;

  if (known.isFixed) {
    return { after: {}, id: known.id, name: known.name, teams: [] };
  }

  // An email once signed in with is theirs. Before that, a newer list puts a wrong one right.
  const isOpen = known.email === null || !known.hasCome;

  const after = {
    ...(isOpen && isNewer(email, known.email) && { email }),
    ...(isNewer(firstDay, known.firstDay) && { firstDay }),
    ...(isNewer<string>(language, known.language) && { language }),
    ...(normalizeName(name) !== normalizeName(known.name) && { name }),
    ...(isNewer(number, known.number) && { number }),
    ...(isNewer(place, known.place) && { place }),
  };

  const had = new Set(known.teams.map((team) => normalizeHeader(team)));
  const isMoved = person.teams.some((team) => !had.has(normalizeHeader(team)));

  return { after, id: known.id, name: known.name, teams: isMoved ? person.teams : [] };
}

/** Who they are once it's saved. Whoever goes from their one team to another doesn't lead the one they left. */
export function withChange(known: KnownPerson, change: PersonChange | undefined): KnownPerson {
  if (!change) {
    return known;
  }

  const isMove = change.teams.length === 1 && known.teams.length === 1;
  return { ...known, ...change.after, leads: isMove ? [] : known.leads };
}
