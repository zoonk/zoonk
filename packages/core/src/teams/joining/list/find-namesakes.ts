import { type KnownPerson } from "./find-change";
import { type Line, firstRowOf } from "./find-who";
import { normalizeName } from "./person-name";

export type Namesake = {
  /** What's typed beside their name. */
  email: string;
  id: string;
  person: { email: string; id: string; name: string };
  row: number;
};

/**
 * Whoever is typed by the name of somebody who's there, with an email nobody has. They can be one person or two, and
 * only whoever typed it knows.
 */
export function findNamesakes(
  people: readonly { known: KnownPerson | null; line: Line }[],
  known: readonly KnownPerson[],
): Namesake[] {
  const found = new Set(people.flatMap(({ known: person }) => (person ? [person.id] : [])));
  const others = known.filter(({ id }) => !found.has(id));

  return people
    .filter((one) => !one.known)
    .flatMap(({ line }) => {
      const name = normalizeName(line.name);
      const row = firstRowOf(line);

      return others
        .filter((person) => normalizeName(person.name) === name)
        .map((person) => ({
          email: line.email,
          id: `name:${row}:${person.id}`,
          person: { email: person.email, id: person.id, name: person.name },
          row,
        }));
    });
}
