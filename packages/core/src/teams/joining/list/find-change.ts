import { normalizeHeader } from "./column-words";
import { type ListedPerson } from "./read-people";
import { isNewName } from "./same-person";

export type PlannedPerson = Omit<
  ListedPerson,
  "email" | "isNamed" | "lead" | "leads" | "mistyped" | "notDay" | "row" | "sheet" | "unread"
> & { email: string; rows: number[] };

export type KnownPerson = {
  email: string;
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

  const after = {
    // One somebody logged in with is theirs. Before that, a newer list puts a wrong one right.
    ...(!known.hasCome && isNewer(email, known.email) && { email }),
    ...(isNewer(firstDay, known.firstDay) && { firstDay }),
    ...(isNewer<string>(language, known.language) && { language }),
    ...(isNewName(name, known.name) && { name }),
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
