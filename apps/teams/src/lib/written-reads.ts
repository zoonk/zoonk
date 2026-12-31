import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeWritten } from "@zoonk/core/teams/results/see-written";

/** Whom somebody wrote to about a course already. */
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
