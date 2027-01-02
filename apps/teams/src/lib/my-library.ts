import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeWhoLearnsAlone } from "@zoonk/core/teams/cover/who-learns-alone";
import { seeLibraryCourse } from "@zoonk/core/teams/library/see-library-course";
import { seeWhatFits } from "@zoonk/core/teams/library/see-what-fits";

export async function getWhoLearnsAlone(company: string) {
  "use cache: private";
  return askTeams(seeWhoLearnsAlone, { company, input: {} });
}

export async function getLibraryCourse({
  chapterId,
  company,
}: {
  chapterId: string;
  company: string;
}) {
  "use cache: private";
  return askTeams(seeLibraryCourse, { company, input: { chapterId } });
}

export async function getWhatFits({
  company,
  trainingId,
}: {
  company: string;
  trainingId: string;
}) {
  "use cache: private";
  return askTeams(seeWhatFits, { company, input: { trainingId } });
}
