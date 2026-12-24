import { type TeamsJob, getTeamsJobKey, getTeamsJobTurn } from "@zoonk/core/teams/jobs";
import { startOnce } from "../_shared/run-token";
import { teamsJobWorkflow } from "./teams-job-workflow";

/** `ask` names this one time somebody asked for it, the same when its start is tried again. */
export function startTeamsJob(job: TeamsJob, ask: string): Promise<string> {
  const token = `teams:${getTeamsJobKey(job)}`;
  return startOnce(teamsJobWorkflow, [job], getTeamsJobTurn(job) ? `${token}:${ask}` : token);
}
