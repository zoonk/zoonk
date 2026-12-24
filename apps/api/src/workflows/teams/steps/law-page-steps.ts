import { listDueLawPages, saveLawPage } from "@zoonk/core/requirements/pages/law-pages";
import { readLawPage } from "@zoonk/core/requirements/pages/read-law-page";
import { keepOurTrainings } from "@zoonk/core/teams/required/keep-our-trainings";

export async function listDueLawPagesStep(): Promise<string[]> {
  "use step";
  return listDueLawPages({ now: new Date() });
}

/** One page, whose words stay out of the run's own record. A page that didn't answer is an answer, kept as one. */
export async function readLawPageStep(url: string): Promise<void> {
  "use step";
  await saveLawPage({ now: new Date(), url, words: await readLawPage(url) });
}

/** Our own courses on what laws ask: an outline for a new card, and those whose lessons are all written open. */
export async function keepLawTrainingsStep(): Promise<void> {
  "use step";

  await keepOurTrainings();
}
