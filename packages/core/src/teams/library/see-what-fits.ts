import { foundRow } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toTerms } from "../../library/sources/material-pages";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { readPictures } from "../pictures/read-pictures";
import { readBrief } from "../trainings/brief";
import { findChaptersAbout } from "../trainings/find-library-chapters";
import { findLawCourses } from "./find-law-courses";
import { type Fit, fitSchema, toLibraryFit } from "./fit";

const MOST = 2;
/** Of the words in a course's name, so one that only shares “work” with what they need isn't it. */
const LEAST_SHARED = 0.6;

function isAbout({ title, words }: { title: string; words: string }): boolean {
  const named = toTerms(title);
  const needed = toTerms(words);
  const shared = [...named].filter((term) => needed.has(term)).length;
  return named.size > 0 && shared / named.size >= LEAST_SHARED;
}

async function findYours(
  db: CompanyDb,
  { trainingId, words }: { trainingId: string; words: string },
): Promise<Fit[]> {
  const trainings = await db.query.teamsTrainings.findMany({
    orderBy: { title: "asc" },
    where: { id: { ne: trainingId }, state: "ready" },
    with: { editions: { columns: { chapterIds: true } } },
  });

  const alike = trainings.filter(({ title }) => isAbout({ title, words }));
  const pictureOf = await readPictures(alike);

  return alike.map((training) => ({
    chapterIds: training.editions.flatMap(({ chapterIds }) => chapterIds),
    kind: "yours",
    picture: pictureOf(training),
    title: training.title,
    trainingId: training.id,
  }));
}

async function findInLibrary(
  client: CompanyDb,
  { language, title }: { language: string; title: string },
): Promise<Fit[]> {
  const [chapter] = await findChaptersAbout({ language, words: title });

  return chapter
    ? [
        await toLibraryFit(client, {
          chapter,
          isWhole: isAbout({ title: chapter.course.title, words: title }),
        }),
      ]
    : [];
}

/** Found by its name, by its law and as one of ours, a course is there once. */
function onceEach(fits: readonly Fit[]): Fit[] {
  const ids = fits.map((fit) => fit.kind === "yours" && fit.trainingId);
  return fits.filter((fit, index) => !ids[index] || ids.indexOf(ids[index]) === index);
}

/** What's there already for a need somebody just typed, the company's own first. No model is asked. */
export const seeWhatFits = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeWhatFits",
  needs: "writes",
  output: z.array(fitSchema),
  reach: "company",
  run: async ({ actor, db: client }, { trainingId }) => {
    const [company, training] = await Promise.all([
      client.query.teamsCompanies.findFirst({ columns: { languages: true } }).then(foundRow),
      client.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
    ]);

    if (!training) {
      return notThere();
    }

    const { title } = training;
    const words = `${title} ${readBrief(training.brief).words}`;
    const [language = DEFAULT_LOCALE] = company.languages;

    const [yours, laws, library] = await Promise.all([
      findYours(client, { trainingId, words }),
      findLawCourses(client, { isSure: true, mayAdd: holdsNeed(actor, "runs"), words }),
      findInLibrary(client, { language, title }),
    ]);

    return onceEach([
      ...yours,
      ...laws.map(({ cardId, picture, title: name, trainingId: lawId }): Fit =>
        lawId
          ? { chapterIds: [], kind: "yours", picture, title: name, trainingId: lawId }
          : { cardId, kind: "law", picture, title: name },
      ),
      ...library,
    ]).slice(0, MOST);
  },
  tool: false,
});
