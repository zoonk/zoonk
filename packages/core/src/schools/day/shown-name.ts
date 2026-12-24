type Named = { calledName: string | null; familyName: string | null; givenName: string };

function firstLetter(words: string | null): string {
  return words?.trim().at(0)?.toUpperCase() ?? "";
}

function getFirst({ calledName, givenName }: Named): string {
  return calledName ?? givenName;
}

export function getFullName(person: Named): string {
  return [getFirst(person), person.familyName].filter(Boolean).join(" ");
}

export function getInitials(person: Named): string {
  const [last = ""] = (person.familyName ?? "").trim().split(/\s+/u).slice(-1);
  return `${firstLetter(getFirst(person))}${firstLetter(last)}`;
}

/** What each student of a class is called there: two Anas are told apart by their family's letter. */
export function nameClassmates<Person extends Named>(
  people: readonly Person[],
): (person: Person) => { full: string; initials: string; short: string } {
  const counts = Map.groupBy(people, (person) => getFirst(person).toLowerCase());

  return (person) => {
    const first = getFirst(person);
    const isShared = (counts.get(first.toLowerCase())?.length ?? 0) > 1;
    const letter = firstLetter(person.familyName);

    return {
      full: getFullName(person),
      initials: getInitials(person),
      short: isShared && letter ? `${first} ${letter}.` : first,
    };
  };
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
