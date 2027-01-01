import { type TeamsJob, getTeamsJobTurn } from "@zoonk/core/teams/jobs";
import { waitForRunToken } from "../_shared/run-token";
import { checkCourse } from "./check-course";
import { finishWaiting } from "./finish-waiting";
import { giveLaw } from "./give-law";
import { giveToAll } from "./give-to-all";
import { movePeopleOfList } from "./move-people";
import { nameCourse } from "./name-course";
import { sendDueMessages } from "./send-due-messages";
import { testSituation } from "./test-situation";
import { writeLanguage } from "./write-language";
import { writeLaw } from "./write-law";
import { writeAskedLessons } from "./write-lessons";
import { writeWords } from "./write-words";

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
    case "finishWaiting":
      return finishWaiting(job.organizationId);
    case "sendMessages":
      await sendDueMessages(job.organizationId);
      return undefined;
    case "giveLaw":
      return giveLaw(job);
    case "giveToAll":
      return giveToAll(job);
    case "checkCourse":
      return checkCourse(job);
    case "nameCourse":
      return nameCourse(job);
    case "writeLanguage":
      return writeLanguage(job);
    case "writeLaw":
      return writeLaw(job);
    case "writeLessons":
      return writeAskedLessons(job);
    case "writeWords":
      return writeWords(job);
    default:
      return job satisfies never;
  }
}
