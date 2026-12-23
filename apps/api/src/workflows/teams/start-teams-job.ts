import { type TeamsJob, getTeamsJobKey } from "@zoonk/core/teams/jobs";
import { startOnce } from "../_shared/run-token";
import { teamsJobWorkflow } from "./teams-job-workflow";

export function startTeamsJob(job: TeamsJob): Promise<string> {
  return startOnce(teamsJobWorkflow, [job], `teams:${getTeamsJobKey(job)}`);
}
