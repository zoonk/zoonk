type Named = { calledName: string | null; familyName: string | null; givenName: string };

/** What saying somebody's name takes. */
export const NAME_PARTS = {
  columns: { calledName: true, familyName: true, givenName: true },
} as const;

function firstLetter(words: string | null): string {
  // Letter by letter: some Japanese names start with one that takes two of a string's places.
  const [first = ""] = words?.trim() ?? "";
  return first.toUpperCase();
}

export function getFirstName({
  calledName,
  givenName,
}: Pick<Named, "calledName" | "givenName">): string {
  return calledName ?? givenName;
}

/** What each of these children is called, by id. */
export function mapFirstNames(
  children: readonly (Pick<Named, "calledName" | "givenName"> & { id: string })[],
): Map<string, string> {
  return new Map(children.map((child) => [child.id, getFirstName(child)]));
}

export function getFullName(person: Named): string {
  return [getFirstName(person), person.familyName].filter(Boolean).join(" ");
}

export function getInitials(person: Named): string {
  const [last = ""] = (person.familyName ?? "").trim().split(/\s+/u).slice(-1);
  return `${firstLetter(getFirstName(person))}${firstLetter(last)}`;
}

type Classmate = Named & {
  /** Their number in the class, which tells apart two with the very same name. */
  number?: number | null;
};

export type ShownName = { full: string; initials: string; kept: string; short: string };

const join = (parts: readonly (number | string | null)[], separator: string) =>
  parts.filter(Boolean).join(separator);

/** From the shortest up, ending with what says the most. */
function listNames(person: Classmate) {
  const first = getFirstName(person);
  const letter = firstLetter(person.familyName);
  const withLetter = letter ? `${first} ${letter}.` : first;
  const full = getFullName(person);
  const { number = null } = person;

  return {
    kept: [first, withLetter, join([withLetter, number], " · ")],
    short: [first, withLetter, full, join([full, number], " · ")],
  };
}

/** Finds the shortest name nobody else there has. */
function tellApart(all: readonly (readonly string[])[]): (names: readonly string[]) => string {
  const counts = Map.groupBy(
    all.flatMap((names) => [...new Set(names.map((name) => name.toLowerCase()))]),
    (name) => name,
  );

  return (names) =>
    names.find((name) => (counts.get(name.toLowerCase())?.length ?? 0) <= 1) ?? names.at(-1) ?? "";
}

/**
 * What each student of a class is called there: two Anas are told apart by their family's letter, and by all of
 * their name when the letter is the same too. A phone keeps no family name, so `kept` goes from the letter to the
 * number.
 */
export function nameClassmates<Person extends Classmate>(
  people: readonly Person[],
): (person: Person) => ShownName {
  const all = people.map((person) => listNames(person));
  const findKept = tellApart(all.map(({ kept }) => kept));
  const findShort = tellApart(all.map(({ short }) => short));

  return (person) => {
    const { kept, short } = listNames(person);

    return {
      full: getFullName(person),
      initials: getInitials(person),
      kept: findKept(kept),
      short: findShort(short),
    };
  };
}

/** Whole names, as a paper prints them. Two with the very same one have their number in the class after it. */
export function tellFullNamesApart(
  all: readonly { full: string; number: number | null }[],
): (one: { full: string; number: number | null }) => string {
  const listFull = ({ full, number }: (typeof all)[number]) => [full, join([full, number], " · ")];
  const find = tellApart(all.map((one) => listFull(one)));
  return (one) => find(listFull(one));
}

/** The order the school keeps its lists in. A number that's missing goes last. */
export function sortClassmates<Student extends { number: number | null; person: Named }>({
  language,
  order,
  students,
}: {
  language: string;
  order: "first-name" | "last-name" | "number";
  students: readonly Student[];
}): Student[] {
  const { compare } = new Intl.Collator(language, { numeric: true, sensitivity: "base" });

  const byName = (a: Student, b: Student) => compare(getFullName(a.person), getFullName(b.person));

  if (order === "number") {
    return students.toSorted(
      (a, b) =>
        (a.number ?? Number.MAX_SAFE_INTEGER) - (b.number ?? Number.MAX_SAFE_INTEGER) ||
        byName(a, b),
    );
  }

  return order === "first-name"
    ? students.toSorted(byName)
    : students.toSorted(
        (a, b) => compare(a.person.familyName ?? "", b.person.familyName ?? "") || byName(a, b),
      );
}
