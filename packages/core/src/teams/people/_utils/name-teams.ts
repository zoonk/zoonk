import { byName } from "./by-name";

type Group = { name: string; people: readonly { personId: string }[] };

/** The teams each person is in, by name. */
export function nameTeams(groups: readonly Group[]): (personId: string) => string[] {
  const teamsOf = Map.groupBy(
    groups.flatMap(({ name, people }) => people.map(({ personId }) => ({ name, personId }))),
    ({ personId }) => personId,
  );

  return (personId) => (teamsOf.get(personId) ?? []).toSorted(byName).map(({ name }) => name);
}
