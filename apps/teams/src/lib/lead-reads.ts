import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeGroup } from "@zoonk/core/teams/giving/see-group";
import { seePlace } from "@zoonk/core/teams/leaving/change-last-day";
import { seeWorkingHours } from "@zoonk/core/teams/messages/change-working-hours";
import { seeWhoLeft } from "@zoonk/core/teams/people/see-who-left";
import { type WorkState } from "@zoonk/core/teams/results/_utils/work-state";
import { listProgress } from "@zoonk/core/teams/results/list-progress";
import { seePerson } from "@zoonk/core/teams/results/see-person";
import { seeProgress } from "@zoonk/core/teams/results/see-progress";
import { seeResults } from "@zoonk/core/teams/results/see-results";

export async function getPerson({ company, personId }: { company: string; personId: string }) {
  "use cache: private";
  return askTeams(seePerson, { company, input: { personId } });
}

export async function getLeftPerson({ company, personId }: { company: string; personId: string }) {
  "use cache: private";
  return askTeams(seeWhoLeft, { company, input: { personId } });
}

export async function getPlace({ company, personId }: { company: string; personId: string }) {
  "use cache: private";
  return askTeams(seePlace, { company, input: { personId } });
}

export async function getGroup({ company, groupId }: { company: string; groupId: string }) {
  "use cache: private";
  return askTeams(seeGroup, { company, input: { groupId } });
}

export async function getProgress({
  company,
  trainingId,
}: {
  company: string;
  trainingId: string;
}) {
  "use cache: private";
  return askTeams(seeProgress, { company, input: { trainingId } });
}

export async function getProgressNames({
  company,
  ...input
}: {
  about?: "news";
  after?: string;
  company: string;
  state?: WorkState;
  trainingId: string;
}) {
  "use cache: private";
  return askTeams(listProgress, { company, input });
}

export async function getResults(company: string) {
  "use cache: private";
  return askTeams(seeResults, { company, input: {} });
}

export async function getWorkingHours(company: string) {
  "use cache: private";
  return askTeams(seeWorkingHours, { company, input: {} });
}
