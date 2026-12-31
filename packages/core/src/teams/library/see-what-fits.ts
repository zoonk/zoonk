import { foundRow } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { toTerms } from "../../library/sources/material-pages";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { readPictures } from "../pictures/read-pictures";
import { readBrief } from "../trainings/brief";
import { findChaptersAbout } from "../trainings/find-library-chapters";
import { findLawCourses } from "./find-law-courses";

const MOST = 2;
/** Of the words in a course's name, so one that only shares “work” with what they need isn't it. */
const LEAST_SHARED = 0.6;

const shownShape = { picture: lessonIconSchema.nullable(), title: z.string() };

const fitSchema = z.discriminatedUnion("kind", [
  z.object({ ...shownShape, kind: z.literal("yours"), trainingId: uuidSchema() }),
  z.object({ ...shownShape, cardId: z.string(), kind: z.literal("law") }),
  z.object({
    ...shownShape,
    chapterId: uuidSchema(),
    /** What they need is that chapter, and not the course it's in. */
    isChapter: z.boolean(),
    kind: z.literal("library"),
  }),
]);

export type Fit = z.output<typeof fitSchema>;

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
  });

  const alike = trainings.filter(({ title }) => isAbout({ title, words }));
  const pictureOf = await readPictures(alike);

  return alike.map((training) => ({
    kind: "yours",
    picture: pictureOf(training),
    title: training.title,
    trainingId: training.id,
  }));
}

async function findInLibrary({
  language,
  title,
}: {
  language: string;
  title: string;
}): Promise<Fit[]> {
  const [found] = await findChaptersAbout({ language, words: title });
  const isWhole = found && isAbout({ title: found.course.title, words: title });

  return found
    ? [
        {
          chapterId: found.id,
          isChapter: !isWhole,
          kind: "library",
          picture: null,
          title: isWhole ? found.course.title : found.title,
        },
      ]
    : [];
}

/** What's there already for a need somebody just typed, the company's own first. No model is asked. */
export const seeWhatFits = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeWhatFits",
  needs: "writes",
  output: z.array(fitSchema),
  reach: "company",
  run: async ({ actor, db }, { trainingId }) => {
    const [company, training] = await Promise.all([
      db.query.teamsCompanies.findFirst({ columns: { languages: true } }).then(foundRow),
      db.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
    ]);

    if (!training) {
      return notThere();
    }

    const { title } = training;
    const words = `${title} ${readBrief(training.brief).words}`;
    const [language = DEFAULT_LOCALE] = company.languages;

    const [yours, laws, library] = await Promise.all([
      findYours(db, { trainingId, words }),
      findLawCourses(db, { isSure: true, mayAdd: holdsNeed(actor, "runs"), words }),
      findInLibrary({ language, title }),
    ]);

    const known = new Set(yours.map((fit) => fit.kind === "yours" && fit.trainingId));

    return [
      ...yours,
      ...laws.flatMap(({ cardId, picture, title: name, trainingId: lawId }): Fit[] => {
        if (!lawId) {
          return [{ cardId, kind: "law", picture, title: name }];
        }

        return known.has(lawId) ? [] : [{ kind: "yours", picture, title: name, trainingId: lawId }];
      }),
      ...library,
    ].slice(0, MOST);
  },
  tool: false,
});
