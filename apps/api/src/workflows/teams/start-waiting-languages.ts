import { startTeamsJob } from "./start-teams-job";

async function listLanguagesToWriteStep() {
  "use step";

  const { listLanguagesToWrite } =
    await import("@zoonk/core/teams/writing/list-languages-to-write");

  return listLanguagesToWrite();
}

export async function startWaitingLanguages(): Promise<void> {
  const jobs = await listLanguagesToWriteStep();
  await Promise.all(jobs.map((job) => startTeamsJob(job, job.requestId)));
}
