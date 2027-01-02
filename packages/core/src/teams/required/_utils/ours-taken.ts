import { type TeamsCompany } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isTaughtHere } from "../../../requirements/course-hours";
import { type Reads } from "../../access/open-door";
import { type ReadLaw } from "../law-reader";
import { type OurCourse, readOurCourse } from "../read-our-course";

/** Our course on a law a company took as we wrote it. Null for its own copy, and for a law we don't teach whole. */
export async function readOursTaken(
  { card, reader }: ReadLaw,
  {
    company: { languages },
    locale,
    training,
  }: {
    company: Pick<TeamsCompany, "languages">;
    locale: string;
    training: { editions: readonly unknown[] };
  },
): Promise<OurCourse | null> {
  return training.editions.length === 0 && isTaughtHere(card, reader)
    ? readOurCourse({ cardId: card.id, languages, locale })
    : null;
}

export const readersSchema = z.object({
  ids: z.array(uuidSchema()),
  language: z.string(),
  names: z.array(z.string()),
  people: z.int(),
});

/** Whoever has our course in another language, since theirs failed. Of several languages, the one most of them read. */
export async function findWithoutTheirs(
  db: Reads<"teamsWorks">,
  {
    company,
    ours,
    trainingId,
  }: {
    company: Pick<TeamsCompany, "languages">;
    ours: Pick<OurCourse, "course" | "failedLanguages"> | null;
    trainingId: string;
  },
): Promise<z.output<typeof readersSchema> | null> {
  const failed = ours?.course === "written" ? ours.failedLanguages : [];
  const languages = failed.filter((language) => company.languages.includes(language));

  const [main = null] = company.languages;
  const readsMain = main !== null && languages.includes(main);

  const works =
    languages.length === 0
      ? []
      : await db.query.teamsWorks.findMany({
          columns: {},
          orderBy: { personId: "asc" },
          where: {
            doneOn: { isNull: true },
            person: {
              OR: [
                { language: { in: languages } },
                ...(readsMain ? [{ language: { isNull: true } } as const] : []),
              ],
              leftOn: { isNull: true },
            },
            trainingId,
          },
          with: { person: { columns: { id: true, language: true, name: true } } },
        });

  const [most] = languages
    .map((language) => ({
      language,
      them: works.flatMap(({ person }) => ((person.language ?? main) === language ? [person] : [])),
    }))
    .toSorted((one, other) => other.them.length - one.them.length);

  return most && most.them.length > 0
    ? {
        ids: most.them.map(({ id }) => id),
        language: most.language,
        names: most.them.map(({ name }) => name),
        people: most.them.length,
      }
    : null;
}
