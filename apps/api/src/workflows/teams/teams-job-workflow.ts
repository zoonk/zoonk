import { type TeamsJob, getTeamsJobTurn } from "@zoonk/core/teams/jobs";
import { waitForRunToken } from "../_shared/run-token";
import { endCallAtDeadline } from "../calls/end-call-at-deadline";
import { finishWaiting } from "./finish-waiting";
import { giveToAll } from "./give-to-all";
import { movePeopleOfList } from "./move-people";
import { testSituation } from "./test-situation";
import { writeCourse } from "./write-course";
import { writeLanguage } from "./write-language";
import { writeAskedLessons } from "./write-lessons";

/** One run for each job, or one after another for those where every ask counts. */
export async function teamsJobWorkflow(job: TeamsJob): Promise<void> {
  "use workflow";

  const turn = getTeamsJobTurn(job);

  if (turn) {
    await waitForRunToken(`teams-turn:${turn}`);
  }

  switch (job.job) {
    case "movePeople":
      return movePeopleOfList(job);
    case "testSituation":
      return testSituation(job);
    case "endCall":
      return endCallAtDeadline({ ...job, deadlineAt: new Date(job.deadlineAt) });
    case "finishWaiting":
      return finishWaiting(job.organizationId);
    case "giveToAll":
      return giveToAll(job);
    case "writeCourse":
      return writeCourse(job);
    case "writeLanguage":
      return writeLanguage(job);
    case "writeLessons":
      return writeAskedLessons(job);
    default:
      return job satisfies never;
  }
}
