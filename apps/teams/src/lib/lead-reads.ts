import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { listTargets } from "@zoonk/core/teams/giving/preview-giving";
import { seeGroup } from "@zoonk/core/teams/giving/see-group";
import { seePlace } from "@zoonk/core/teams/leaving/change-last-day";
import { seeWorkingHours } from "@zoonk/core/teams/messages/change-working-hours";
import { seeWhoLeft } from "@zoonk/core/teams/people/see-who-left";
import { seePerson } from "@zoonk/core/teams/results/see-person";
import { seeProgress } from "@zoonk/core/teams/results/see-progress";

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

export async function getGroup({
  company,
  ...input
}: {
  company: string;
  groupId: string;
  /** How many of its people. */
  shown?: number;
}) {
  "use cache: private";
  return askTeams(seeGroup, { company, input });
}

/** The teams somebody may give to, with a few of the faces in each. */
export async function getTargets(company: string) {
  "use cache: private";
  return askTeams(listTargets, { company, input: {} });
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

export async function getWorkingHours(company: string) {
  "use cache: private";
  return askTeams(seeWorkingHours, { company, input: {} });
}
