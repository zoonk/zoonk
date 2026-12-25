import "server-only";
import { askOwn } from "@zoonk/core/teams/access/run-own-capability";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeMyMonth } from "@zoonk/core/teams/path/my-month";
import { seeFirstMonth } from "@zoonk/core/teams/path/see-first-month";
import { listPaths, seePath } from "@zoonk/core/teams/path/see-paths";

export async function getPaths(company: string) {
  "use cache: private";
  return askTeams(listPaths, { company, input: {} });
}

export async function getPath({ company, pathId }: { company: string; pathId: string }) {
  "use cache: private";
  return askTeams(seePath, { company, input: { pathId } });
}

export async function getFirstMonth({ company, personId }: { company: string; personId: string }) {
  "use cache: private";
  return askTeams(seeFirstMonth, { company, input: { personId } });
}

export async function getMyMonth(company: string) {
  "use cache: private";
  return askOwn(seeMyMonth, { company, input: {} });
}
