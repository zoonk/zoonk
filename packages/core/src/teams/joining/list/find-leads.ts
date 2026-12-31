import { normalizeHeader } from "./column-words";
import { type PlannedPerson } from "./find-change";
import { type Led } from "./find-who";
import { normalizeName } from "./person-name";

/** `leads` are the teams they lead already. */
type Who = Pick<PlannedPerson, "email" | "name"> & { leads: readonly string[] };

function isThem({ email, name }: Who, lead: string): boolean {
  return email === lead.toLowerCase() || normalizeName(name) === normalizeName(lead);
}

function isLeading({ leads }: Who, team: string): boolean {
  return leads.some((led) => normalizeHeader(led) === normalizeHeader(team));
}

/** `lead` is how they're written, `name` who that is, and `lines` whoever they lead by it. */
export type NewLead = Led & { lines: string[]; name: string };

/**
 * Whoever is written beside a team that somebody comes to be in, or is in already, less whoever leads it now. A name
 * nobody has, or two people have, leads nothing.
 */
export function findLeads(
  people: readonly { leads: readonly Led[]; line: string; teams: readonly string[] }[],
  who: readonly Who[],
): NewLead[] {
  const written = Map.groupBy(
    people.flatMap(({ leads, line, teams }) =>
      leads.filter(({ team }) => teams.includes(team)).map((one) => ({ ...one, line })),
    ),
    ({ lead, team }) => `${normalizeHeader(team)}:${normalizeName(lead)}`,
  );

  const findOne = (lead: string) => {
    const same = who.filter((one) => isThem(one, lead));

    return (
      same.find(({ email }) => email === lead.toLowerCase()) ?? (same.length === 1 ? same[0] : null)
    );
  };

  return [...written.values()].flatMap((all) => {
    const [first] = all;
    const one = first && findOne(first.lead);

    if (!first || !one || isLeading(one, first.team)) {
      return [];
    }

    return [
      { lead: first.lead, lines: all.map(({ line }) => line), name: one.name, team: first.team },
    ];
  });
}
