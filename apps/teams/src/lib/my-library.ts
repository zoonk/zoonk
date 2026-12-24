import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeWhoLearnsAlone } from "@zoonk/core/teams/cover/who-learns-alone";
import { seeLibraryChapter } from "@zoonk/core/teams/library/see-library-chapter";

export async function getWhoLearnsAlone(company: string) {
  "use cache: private";
  return askTeams(seeWhoLearnsAlone, { company, input: {} });
}

export async function getLibraryChapter({
  chapterId,
  company,
}: {
  chapterId: string;
  company: string;
}) {
  "use cache: private";
  return askTeams(seeLibraryChapter, { company, input: { chapterId } });
}
