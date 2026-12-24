import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { endCallAtDeadline } from "../calls/end-call-at-deadline";
import { finishWithoutPractice } from "./finish-without-practice";
import { giveToAll } from "./give-to-all";
import { movePeopleOfList } from "./move-people";
import { testSituation } from "./test-situation";
import { writeCourse } from "./write-course";
import { writeLanguage } from "./write-language";
import { writeAskedLessons } from "./write-lessons";

/** One run for each job, whoever asks for it and however many times. */
export async function teamsJobWorkflow(job: TeamsJob): Promise<void> {
  "use workflow";

  switch (job.job) {
    case "movePeople":
      return movePeopleOfList(job);
    case "testSituation":
      return testSituation(job);
    case "endCall":
      return endCallAtDeadline({ ...job, deadlineAt: new Date(job.deadlineAt) });
    case "finishWithoutPractice":
      return finishWithoutPractice(job.organizationId);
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
