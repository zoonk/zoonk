import { type ListContact, type ListStudent } from "./list-contract";

export function unique<T>(items: readonly T[], toKey: (item: T) => string): T[] {
  const seen = new Set<string>();

  return items.filter((item) => {
    const isNew = !seen.has(toKey(item));
    seen.add(toKey(item));
    return isNew;
  });
}

export function joinContacts(contacts: readonly ListContact[]): ListContact[] {
  return unique(contacts, ({ address, channel }) => `${channel} ${address}`);
}

type AnyPerson = Pick<
  ListStudent,
  "birthDate" | "calledName" | "contacts" | "familyName" | "givenName" | "id" | "languages" | "rows"
> & { numbers: ListStudent["numbers"] };

/** Lines about one person become one, and each keeps the first answer any of them gave. */
export function joinPerson<T extends AnyPerson>(id: string, [first, ...others]: [T, ...T[]]): T {
  const same = [first, ...others];

  // "Maya J. Singh" says more than "Maya Singh".
  const fullest = same.toSorted(
    (one, other) =>
      `${other.givenName}${other.familyName ?? ""}`.length -
      `${one.givenName}${one.familyName ?? ""}`.length,
  )[0];

  return {
    ...first,
    birthDate: same.find(({ birthDate }) => birthDate)?.birthDate ?? null,
    calledName: same.find(({ calledName }) => calledName)?.calledName ?? null,
    contacts: joinContacts(same.flatMap(({ contacts }) => contacts)),
    familyName: fullest?.familyName ?? null,
    givenName: fullest?.givenName ?? first.givenName,
    id,
    languages: [...new Set(same.flatMap(({ languages }) => languages))],
    numbers: unique(
      same.flatMap(({ numbers }) => numbers),
      ({ label }) => label,
    ),
    rows: same.flatMap(({ rows }) => rows),
  };
}
