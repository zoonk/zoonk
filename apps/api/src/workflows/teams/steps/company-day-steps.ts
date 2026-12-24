import {
  giveToday,
  listTeamsCompanies,
  movePeopleToday,
} from "@zoonk/core/teams/people/start-company-day";

export async function listTeamsCompaniesStep(): Promise<string[]> {
  "use step";

  return listTeamsCompanies();
}

/** One lot of whoever comes in today per step, so each stays within a function's time. */
export async function movePeopleTodayStep(organizationId: string): Promise<boolean> {
  "use step";

  return movePeopleToday({ now: new Date(), organizationId });
}

/** One lot of people per step. */
export async function giveTodayStep(input: {
  after: string | null;
  organizationId: string;
}): Promise<string | null> {
  "use step";

  return giveToday({ ...input, now: new Date() });
}
