import { normalizeString } from "@zoonk/utils/string";

type Student = { classKeys: readonly string[]; familyName: string | null; givenName: string };

/**
 * What a practice space calls its students: a first name, with the family's initial only where two in a
 * class would be the same. The same list always gives the same names, which is how the whole one finds
 * them again.
 */
export function namePractice(students: readonly Student[]): string[] {
  const toKey = ({ classKeys, givenName }: Student) =>
    `${classKeys[0] ?? ""} ${normalizeString(givenName)}`;

  const counts = Map.groupBy(students, toKey);
  const used = new Map<string, number>();

  return students.map((student) => {
    const isShared = (counts.get(toKey(student))?.length ?? 0) > 1;
    const [initial] = student.familyName ?? "";

    const name =
      isShared && initial ? `${student.givenName} ${initial.toUpperCase()}.` : student.givenName;

    const key = `${student.classKeys[0] ?? ""} ${normalizeString(name)}`;
    const times = (used.get(key) ?? 0) + 1;
    used.set(key, times);
    return times > 1 ? `${name} ${times}` : name;
  });
}
