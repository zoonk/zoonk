import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeMyTeam } from "@zoonk/core/teams/results/see-my-team";
import { seeWritten } from "@zoonk/core/teams/results/see-written";

/** For My team and Today, and nothing else that a new server would load before its first page. */

export async function getMyTeam(company: string) {
  "use cache: private";
  return askTeams(seeMyTeam, { company, input: {} });
}

export async function getWritten({
  company,
  ...about
}: {
  company: string;
  id: string;
  kind: "situation" | "training";
}) {
  "use cache: private";
  return askTeams(seeWritten, { company, input: about });
}
