import { type listGroups } from "@zoonk/core/teams/people/groups";
import { type z } from "zod";

export type Team = z.output<typeof listGroups.output>[number];

/** With what comes after them, two rows on a laptop. */
const FIRST_TEAMS = 7;

/** Those with the most people, where some don't fit. Only these go to the browser. */
export function pickFirstTeams(teams: readonly Team[]): { teams: readonly Team[]; total: number } {
  return {
    teams:
      teams.length > FIRST_TEAMS
        ? teams.toSorted((a, b) => b.people - a.people).slice(0, FIRST_TEAMS)
        : teams,
    total: teams.length,
  };
}
