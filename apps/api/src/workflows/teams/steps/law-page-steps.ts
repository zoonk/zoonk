import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import { listDueLawPages, saveLawPage } from "@zoonk/core/requirements/pages/law-pages";
import { readLawPage } from "@zoonk/core/requirements/pages/read-law-page";
import {
  type KeptTrainings,
  keepOurTrainings,
} from "@zoonk/core/teams/required/keep-our-trainings";

export async function listDueLawPagesStep(): Promise<string[]> {
  "use step";
  return listDueLawPages({ now: new Date() });
}

/** One page, whose words stay out of the run's own record. A page that didn't answer is an answer, kept as one. */
export async function readLawPageStep(url: string): Promise<void> {
  "use step";
  await saveLawPage({ now: new Date(), url, words: await readLawPage(url) });
}

export async function keepLawTrainingsStep(): Promise<CourseContentWrite<KeptTrainings>> {
  "use step";

  return collectCourseContentTags(() => keepOurTrainings());
}
