import { type Requirement } from "./part-words";

type Covered = Requirement["covered"][number] & { kind: "covered" };
type Missing = Requirement["missing"][number] & { kind: "missing" };

export type TrainingPerson = Covered | Missing;

/** Whoever has it left comes first, then whoever doesn't need it for now, then whoever has it. */
export function listPeople({ covered, missing }: Requirement): TrainingPerson[] {
  const open = missing.map((person) => ({ ...person, kind: "missing" as const }));

  return [
    ...open.filter(({ excused }) => !excused),
    ...open.filter(({ excused }) => excused),
    ...covered
      .map((person) => ({ ...person, kind: "covered" as const }))
      .toSorted((a, b) => a.name.localeCompare(b.name)),
  ];
}

/** What a team's bar counts. Whoever is excused isn't in it, as they aren't in the number over it. */
export type TeamCount = { all: number; done: number; id: string | null; name: string | null };

/** Each person in the first of their teams alone, so the bars add up to the number over them. */
export function getTeamOf({ groups }: Requirement): (person: TrainingPerson) => string | null {
  const known = groups.map(({ id }) => id);

  const teamOf = ({ groupIds }: TrainingPerson) =>
    known.find((id) => groupIds.includes(id)) ?? null;

  return teamOf;
}

/** Those with most left come first, and whoever is in no team last. */
export function countTeams(required: Requirement): TeamCount[] {
  const teamOf = getTeamOf(required);

  const counted = listPeople(required).filter(
    (person) => person.kind === "covered" || !person.excused,
  );

  const byTeam = Map.groupBy(counted, (person) => teamOf(person));

  return [...byTeam]
    .map(([id, people]) => ({
      all: people.length,
      done: people.filter(({ kind }) => kind === "covered").length,
      id,
      name: required.groups.find((group) => group.id === id)?.name ?? null,
    }))
    .toSorted(
      (a, b) => Number(a.id === null) - Number(b.id === null) || b.all - b.done - (a.all - a.done),
    );
}
