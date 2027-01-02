import { getFirstName } from "@zoonk/utils/first-name";

/** Each by their first name. Two people called Ivy are told apart by their whole ones. */
export function listShortNames(
  people: readonly { id: string; name: string }[],
): ReadonlyMap<string, string> {
  const alike = Map.groupBy(people, ({ name }) => getFirstName(name));

  return new Map(
    people.map(({ id, name }) => {
      const first = getFirstName(name);
      return [id, alike.get(first)?.length === 1 ? first : name];
    }),
  );
}
